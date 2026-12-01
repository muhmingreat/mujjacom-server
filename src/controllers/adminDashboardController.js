
import User from "../models/User.js";
import Estate from "../models/Estate.js";
import Property from "../models/Property.js";
import Application from "../models/Application.js";
import Transaction from "../models/Transaction.js";

const MEMBER_ROLES = ["user", "agent", "developer"];

const PROPERTY_REVIEW_STATUSES = [
  "pending_review",
  "under_review"
];

const PENDING_APPLICATION_STATUSES = [
  "pending",
  "under_review"
];

export async function getAdminDashboardStats(req, res, next) {
  try {
    const [
      totalMembers,
      totalEstates,
      totalProperties,
      pendingPropertyReviews,
      pendingApplications,
      totalApplications,
      totalTransactions
    ] = await Promise.all([
      User.countDocuments({
        role: { $in: MEMBER_ROLES }
      }),

      Estate.countDocuments({}),

      Property.countDocuments({}),

      Property.countDocuments({
        verificationStatus: {
          $in: PROPERTY_REVIEW_STATUSES
        }
      }),

      Application.countDocuments({
        status: {
          $in: PENDING_APPLICATION_STATUSES
        }
      }),

      Application.countDocuments({}),

      Transaction.countDocuments({})
    ]);

    return res.status(200).json({
      success: true,
      stats: {
        totalMembers,
        totalEstates,
        totalProperties,
        pendingPropertyReviews,
        pendingApplications,
        totalApplications,
        totalTransactions
      }
    });
  } catch (error) {
    next(error);
  }
}
