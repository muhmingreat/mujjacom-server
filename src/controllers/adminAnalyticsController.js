
import User from "../models/User.js";
import Estate from "../models/Estate.js";
import Property from "../models/Property.js";
import Application from "../models/Application.js";
import Transaction from "../models/Transaction.js";
import TransactionPayment from "../models/TransactionPayment.js";
import Enquiry from "../models/Enquiry.js";

const MEMBER_ROLES = ["user", "agent", "developer"];
const PROFESSIONAL_ROLES = ["agent", "developer"];

function getDateRange(query) {
  const now = new Date();
  const defaultStart = new Date(now);

  defaultStart.setMonth(defaultStart.getMonth() - 11);
  defaultStart.setDate(1);
  defaultStart.setHours(0, 0, 0, 0);

  const startDate = query.startDate
    ? new Date(`${query.startDate}T00:00:00.000Z`)
    : defaultStart;

  const endDate = query.endDate
    ? new Date(`${query.endDate}T23:59:59.999Z`)
    : now;

  if (
    Number.isNaN(startDate.getTime()) ||
    Number.isNaN(endDate.getTime()) ||
    startDate > endDate
  ) {
    return null;
  }

  return { startDate, endDate };
}

const dateMatch = (field, startDate, endDate) => ({
  [field]: {
    $gte: startDate,
    $lte: endDate
  }
});

const groupByStatus = (Model, field, startDate, endDate) =>
  Model.aggregate([
    {
      $match: dateMatch("createdAt", startDate, endDate)
    },
    {
      $group: {
        _id: `$${field}`,
        count: { $sum: 1 }
      }
    },
    {
      $sort: { count: -1 }
    }
  ]);

const monthlyTrend = (Model, match, dateField = "createdAt") =>
  Model.aggregate([
    { $match: match },
    {
      $group: {
        _id: {
          $dateToString: {
            format: "%Y-%m",
            date: `$${dateField}`
          }
        },
        count: { $sum: 1 }
      }
    },
    { $sort: { _id: 1 } }
  ]);

const enquiryPerformance = (assignmentField, requiredRole, startDate, endDate) =>
  Enquiry.aggregate([
    {
      $match: {
        ...dateMatch("createdAt", startDate, endDate),
        [assignmentField]: { $ne: null }
      }
    },
    {
      $lookup: {
        from: "users",
        localField: assignmentField,
        foreignField: "_id",
        as: "assignee"
      }
    },
    {
      $unwind: "$assignee"
    },
    {
      $match: {
        "assignee.role": requiredRole
      }
    },
    {
      $group: {
        _id: "$assignee._id",
        firstName: { $first: "$assignee.firstName" },
        lastName: { $first: "$assignee.lastName" },
        totalEnquiries: { $sum: 1 },
        new: {
          $sum: {
            $cond: [{ $eq: ["$status", "new"] }, 1, 0]
          }
        },
        contacted: {
          $sum: {
            $cond: [{ $eq: ["$status", "contacted"] }, 1, 0]
          }
        },
        inProgress: {
          $sum: {
            $cond: [{ $eq: ["$status", "in_progress"] }, 1, 0]
          }
        },
        closed: {
          $sum: {
            $cond: [{ $eq: ["$status", "closed"] }, 1, 0]
          }
        }
      }
    },
    {
      $project: {
        _id: 1,
        name: {
          $trim: {
            input: {
              $concat: [
                { $ifNull: ["$firstName", ""] },
                " ",
                { $ifNull: ["$lastName", ""] }
              ]
            }
          }
        },
        totalEnquiries: 1,
        new: 1,
        contacted: 1,
        inProgress: 1,
        closed: 1
      }
    },
    {
      $sort: {
        totalEnquiries: -1,
        name: 1
      }
    }
  ]);

const outstandingTransactionBalances = (startDate, endDate) =>
  Transaction.aggregate([
    {
      $match: dateMatch("createdAt", startDate, endDate)
    },
    {
      $lookup: {
        from: "transactionpayments",
        let: {
          transactionId: "$_id",
          transactionCurrency: "$currency"
        },
        pipeline: [
          {
            $match: {
              status: "verified",
              $expr: {
                $and: [
                  { $eq: ["$transaction", "$$transactionId"] },
                  { $eq: ["$currency", "$$transactionCurrency"] }
                ]
              }
            }
          },
          {
            $group: {
              _id: null,
              totalPaid: { $sum: "$amount" }
            }
          }
        ],
        as: "verifiedPayments"
      }
    },
    {
      $addFields: {
        verifiedPaid: {
          $ifNull: [
            { $arrayElemAt: ["$verifiedPayments.totalPaid", 0] },
            0
          ]
        },
        agreedAmountSafe: {
          $ifNull: ["$agreedAmount", 0]
        }
      }
    },
    {
      $addFields: {
        outstandingBalance: {
          $subtract: ["$agreedAmountSafe", "$verifiedPaid"]
        }
      }
    },
    {
      $group: {
        _id: {
          currency: "$currency",
          transactionType: "$transactionType",
          status: "$status"
        },
        transactionCount: { $sum: 1 },
        agreedValue: { $sum: "$agreedAmountSafe" },
        verifiedPaid: { $sum: "$verifiedPaid" },
        outstandingBalance: { $sum: "$outstandingBalance" }
      }
    },
    {
      $sort: {
        "_id.currency": 1,
        "_id.transactionType": 1,
        "_id.status": 1
      }
    }
  ]);

export async function getAdminAnalytics(req, res, next) {
  try {
    const range = getDateRange(req.query);

    if (!range) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid date range."
      });
    }

    const { startDate, endDate } = range;

    const memberFilter = {
      role: { $in: MEMBER_ROLES },
      ...dateMatch("createdAt", startDate, endDate)
    };

    const professionalFilter = {
      role: { $in: PROFESSIONAL_ROLES },
      ...dateMatch("createdAt", startDate, endDate)
    };

    const enquiryFilter = dateMatch("createdAt", startDate, endDate);

    const [
      totalMembers,
      totalEstates,
      totalProperties,
      totalApplications,
      totalTransactions,
      totalEnquiries,
      totalProfessionalAccounts,

      memberTrend,
      applicationTrend,
      enquiryTrend,

      applicationStatuses,
      estatePublicationStatuses,
      estateDevelopmentStatuses,
      propertyStatuses,
      propertyVerificationStatuses,
      transactionTypes,
      transactionStatuses,

      enquiryEntityTypes,
      enquiryStatuses,
      professionalAccountStatuses,

      agentPerformance,
      developerPerformance,
      unassignedAgentEnquiries,
      unassignedDeveloperEnquiries,

      transactionValues,
      paymentStatuses,
      verifiedPaymentTotals,
      outstandingBalances
    ] = await Promise.all([
      User.countDocuments(memberFilter),
      Estate.countDocuments(enquiryFilter),
      Property.countDocuments(enquiryFilter),
      Application.countDocuments(enquiryFilter),
      Transaction.countDocuments(enquiryFilter),
      Enquiry.countDocuments(enquiryFilter),
      User.countDocuments(professionalFilter),

      monthlyTrend(User, memberFilter),
      monthlyTrend(Application, enquiryFilter),
      monthlyTrend(Enquiry, enquiryFilter),

      groupByStatus(Application, "status", startDate, endDate),
      groupByStatus(Estate, "publicationStatus", startDate, endDate),
      groupByStatus(Estate, "developmentStatus", startDate, endDate),
      groupByStatus(Property, "status", startDate, endDate),
      groupByStatus(Property, "verificationStatus", startDate, endDate),
      groupByStatus(Transaction, "transactionType", startDate, endDate),
      groupByStatus(Transaction, "status", startDate, endDate),

      groupByStatus(Enquiry, "entityType", startDate, endDate),
      groupByStatus(Enquiry, "status", startDate, endDate),

      User.aggregate([
        {
          $match: professionalFilter
        },
        {
          $group: {
            _id: {
              role: "$role",
              professionalStatus: "$professionalStatus"
            },
            count: { $sum: 1 }
          }
        },
        {
          $sort: {
            "_id.role": 1,
            count: -1
          }
        }
      ]),

      enquiryPerformance("assignedAgent", "agent", startDate, endDate),
      enquiryPerformance("assignedDeveloper", "developer", startDate, endDate),

      Enquiry.countDocuments({
        ...enquiryFilter,
        assignedAgent: null
      }),

      Enquiry.countDocuments({
        ...enquiryFilter,
        assignedDeveloper: null
      }),

      Transaction.aggregate([
        {
          $match: dateMatch("createdAt", startDate, endDate)
        },
        {
          $group: {
            _id: {
              currency: "$currency",
              transactionType: "$transactionType"
            },
            transactionCount: { $sum: 1 },
            agreedValue: { $sum: "$agreedAmount" }
          }
        },
        {
          $sort: {
            "_id.currency": 1,
            "_id.transactionType": 1
          }
        }
      ]),

      TransactionPayment.aggregate([
        {
          $match: dateMatch("createdAt", startDate, endDate)
        },
        {
          $group: {
            _id: {
              status: "$status",
              currency: "$currency"
            },
            count: { $sum: 1 },
            amount: { $sum: "$amount" }
          }
        },
        {
          $sort: {
            "_id.currency": 1,
            "_id.status": 1
          }
        }
      ]),

      TransactionPayment.aggregate([
        {
          $match: {
            status: "verified",
            ...dateMatch("verifiedAt", startDate, endDate)
          }
        },
        {
          $group: {
            _id: "$currency",
            verifiedPaymentCount: { $sum: 1 },
            verifiedAmount: { $sum: "$amount" }
          }
        },
        {
          $sort: { _id: 1 }
        }
      ]),

      outstandingTransactionBalances(startDate, endDate)
    ]);

    return res.status(200).json({
      success: true,

      range: {
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString()
      },

      summary: {
        totalMembers,
        totalEstates,
        totalProperties,
        totalApplications,
        totalTransactions,
        totalEnquiries,
        totalProfessionalAccounts
      },

      trends: {
        memberRegistrations: memberTrend,
        applications: applicationTrend,
        enquiries: enquiryTrend
      },

      breakdowns: {
        applicationStatuses,
        estatePublicationStatuses,
        estateDevelopmentStatuses,
        propertyStatuses,
        propertyVerificationStatuses,
        transactionTypes,
        transactionStatuses,
        enquiryEntityTypes,
        enquiryStatuses,
        professionalAccountStatuses
      },

      performance: {
        agents: agentPerformance,
        developers: developerPerformance,
        unassignedAgentEnquiries,
        unassignedDeveloperEnquiries
      },

      financials: {
        transactionValues,
        paymentStatuses,
        verifiedPaymentTotals,
        outstandingBalances
      }
    });
  } catch (error) {
    next(error);
  }
}





// import User from "../models/User.js";
// import Estate from "../models/Estate.js";
// import Property from "../models/Property.js";
// import Application from "../models/Application.js";
// import Transaction from "../models/Transaction.js";
// import TransactionPayment from "../models/TransactionPayment.js";

// const MEMBER_ROLES = ["user", "agent", "developer"];

// function getDateRange(query) {
//   const now = new Date();
//   const defaultStart = new Date(now);
//   defaultStart.setMonth(defaultStart.getMonth() - 11);
//   defaultStart.setDate(1);
//   defaultStart.setHours(0, 0, 0, 0);

//   const startDate = query.startDate
//     ? new Date(`${query.startDate}T00:00:00.000Z`)
//     : defaultStart;

//   const endDate = query.endDate
//     ? new Date(`${query.endDate}T23:59:59.999Z`)
//     : now;

//   if (
//     Number.isNaN(startDate.getTime()) ||
//     Number.isNaN(endDate.getTime()) ||
//     startDate > endDate
//   ) {
//     return null;
//   }

//   return { startDate, endDate };
// }

// const dateMatch = (field, startDate, endDate) => ({
//   [field]: { $gte: startDate, $lte: endDate }
// });

// const groupByStatus = (Model, field, startDate, endDate) =>
//   Model.aggregate([
//     { $match: dateMatch("createdAt", startDate, endDate) },
//     {
//       $group: {
//         _id: `$${field}`,
//         count: { $sum: 1 }
//       }
//     },
//     { $sort: { count: -1 } }
//   ]);

// const monthlyTrend = (Model, match, dateField = "createdAt") =>
//   Model.aggregate([
//     { $match: match },
//     {
//       $group: {
//         _id: {
//           $dateToString: {
//             format: "%Y-%m",
//             date: `$${dateField}`
//           }
//         },
//         count: { $sum: 1 }
//       }
//     },
//     { $sort: { _id: 1 } }
//   ]);

// export async function getAdminAnalytics(req, res, next) {
//   try {
//     const range = getDateRange(req.query);

//     if (!range) {
//       return res.status(400).json({
//         success: false,
//         message: "Please provide a valid date range."
//       });
//     }

//     const { startDate, endDate } = range;

//     const [
//       totalMembers,
//       totalEstates,
//       totalProperties,
//       totalApplications,
//       totalTransactions,
//       memberTrend,
//       applicationTrend,
//       applicationStatuses,
//       estatePublicationStatuses,
//       estateDevelopmentStatuses,
//       propertyStatuses,
//       propertyVerificationStatuses,
//       transactionTypes,
//       transactionStatuses,
//       transactionValues,
//       paymentStatuses,
//       verifiedPaymentTotals
//     ] = await Promise.all([
//       User.countDocuments({
//         role: { $in: MEMBER_ROLES },
//         ...dateMatch("createdAt", startDate, endDate)
//       }),
//       Estate.countDocuments(dateMatch("createdAt", startDate, endDate)),
//       Property.countDocuments(dateMatch("createdAt", startDate, endDate)),
//       Application.countDocuments(dateMatch("createdAt", startDate, endDate)),
//       Transaction.countDocuments(dateMatch("createdAt", startDate, endDate)),

//       monthlyTrend(
//         User,
//         {
//           role: { $in: MEMBER_ROLES },
//           ...dateMatch("createdAt", startDate, endDate)
//         }
//       ),
//       monthlyTrend(
//         Application,
//         dateMatch("createdAt", startDate, endDate)
//       ),

//       groupByStatus(Application, "status", startDate, endDate),
//       groupByStatus(Estate, "publicationStatus", startDate, endDate),
//       groupByStatus(Estate, "developmentStatus", startDate, endDate),
//       groupByStatus(Property, "status", startDate, endDate),
//       groupByStatus(Property, "verificationStatus", startDate, endDate),
//       groupByStatus(Transaction, "transactionType", startDate, endDate),
//       groupByStatus(Transaction, "status", startDate, endDate),

//       Transaction.aggregate([
//         { $match: dateMatch("createdAt", startDate, endDate) },
//         {
//           $group: {
//             _id: {
//               currency: "$currency",
//               transactionType: "$transactionType"
//             },
//             transactionCount: { $sum: 1 },
//             agreedValue: { $sum: "$agreedAmount" }
//           }
//         },
//         { $sort: { "_id.currency": 1, "_id.transactionType": 1 } }
//       ]),

//       TransactionPayment.aggregate([
//         { $match: dateMatch("createdAt", startDate, endDate) },
//         {
//           $group: {
//             _id: {
//               status: "$status",
//               currency: "$currency"
//             },
//             count: { $sum: 1 },
//             amount: { $sum: "$amount" }
//           }
//         },
//         { $sort: { "_id.currency": 1, "_id.status": 1 } }
//       ]),

//       TransactionPayment.aggregate([
//         {
//           $match: {
//             status: "verified",
//             ...dateMatch("verifiedAt", startDate, endDate)
//           }
//         },
//         {
//           $group: {
//             _id: "$currency",
//             verifiedPaymentCount: { $sum: 1 },
//             verifiedAmount: { $sum: "$amount" }
//           }
//         },
//         { $sort: { _id: 1 } }
//       ])
//     ]);

//     return res.status(200).json({
//       success: true,
//       range: {
//         startDate: startDate.toISOString(),
//         endDate: endDate.toISOString()
//       },
//       summary: {
//         totalMembers,
//         totalEstates,
//         totalProperties,
//         totalApplications,
//         totalTransactions
//       },
//       trends: {
//         memberRegistrations: memberTrend,
//         applications: applicationTrend
//       },
//       breakdowns: {
//         applicationStatuses,
//         estatePublicationStatuses,
//         estateDevelopmentStatuses,
//         propertyStatuses,
//         propertyVerificationStatuses,
//         transactionTypes,
//         transactionStatuses
//       },
//       financials: {
//         transactionValues,
//         paymentStatuses,
//         verifiedPaymentTotals
//       }
//     });
//   } catch (error) {
//     next(error);
//   }
// }
