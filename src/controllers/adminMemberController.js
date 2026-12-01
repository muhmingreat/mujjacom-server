
import mongoose from "mongoose";
import AdminMemberAudit from "../models/AdminMemberAudit.js";
import User from "../models/User.js";

const MEMBER_ROLES = ["user", "agent", "developer"];
const ACCOUNT_STATUSES = ["active", "suspended", "deactivated"];
const PROFESSIONAL_STATUSES = [
  "not_applicable",
  "pending",
  "approved",
  "rejected"
];

export async function getAllAdminMembers(req, res, next) {
  try {
    const {
      search = "",
      role = "",
      status = "",
      emailVerified = "",
      professionalStatus = "",
      page = 1,
      limit = 12,
      sort = "newest"
    } = req.query;

    const filter = {};

    if (role) {
      if (!MEMBER_ROLES.includes(role)) {
        return res.status(400).json({
          success: false,
          message: "Invalid member role."
        });
      }
      filter.role = role;
    } else {
      filter.role = { $in: MEMBER_ROLES };
    }

    if (status) {
      if (!ACCOUNT_STATUSES.includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid account status."
        });
      }
      filter.accountStatus = status;
    }

    if (professionalStatus) {
      if (!PROFESSIONAL_STATUSES.includes(professionalStatus)) {
        return res.status(400).json({
          success: false,
          message: "Invalid professional status."
        });
      }
      filter.professionalStatus = professionalStatus;
    }

    if (emailVerified !== "") {
      if (!["true", "false"].includes(emailVerified)) {
        return res.status(400).json({
          success: false,
          message: "Invalid email verification filter."
        });
      }
      filter.isEmailVerified = emailVerified === "true";
    }

    if (typeof search === "string" && search.trim()) {
      const safeSearch = search.trim().slice(0, 100);
      const escapedSearch = safeSearch.replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
      );

      filter.$or = [
        { firstName: { $regex: escapedSearch, $options: "i" } },
        { lastName: { $regex: escapedSearch, $options: "i" } },
        { email: { $regex: escapedSearch, $options: "i" } },
        { phone: { $regex: escapedSearch, $options: "i" } }
      ];
    }

    const currentPage = Math.max(1, Number.parseInt(page, 10) || 1);
    const pageSize = Math.min(
      50,
      Math.max(1, Number.parseInt(limit, 10) || 12)
    );

    const sortOrder = sort === "oldest" ? 1 : -1;

    const [members, total] = await Promise.all([
      User.find(filter)
        .select(
          "firstName lastName email phone role professionalStatus accountStatus isEmailVerified createdAt lastLoginAt"
        )
        .sort({ createdAt: sortOrder })
        .skip((currentPage - 1) * pageSize)
        .limit(pageSize)
        .lean(),

      User.countDocuments(filter)
    ]);

    const totalPages = Math.ceil(total / pageSize);

    return res.status(200).json({
      success: true,
      data: members,
      pagination: {
        total,
        page: currentPage,
        limit: pageSize,
        totalPages,
        hasNextPage: currentPage < totalPages,
        hasPreviousPage: currentPage > 1
      }
    });
  } catch (error) {
    next(error);
  }
}

export async function getAdminMemberStats(req, res, next) {
  try {
    const memberFilter = { role: { $in: MEMBER_ROLES } };

    const [
      total,
      active,
      suspended,
      deactivated,
      unverified,
      agents,
      developers,
      pendingProfessionals,
      approvedProfessionals
    ] = await Promise.all([
      User.countDocuments(memberFilter),
      User.countDocuments({ ...memberFilter, accountStatus: "active" }),
      User.countDocuments({ ...memberFilter, accountStatus: "suspended" }),
      User.countDocuments({ ...memberFilter, accountStatus: "deactivated" }),
      User.countDocuments({ ...memberFilter, isEmailVerified: false }),
      User.countDocuments({ ...memberFilter, role: "agent" }),
      User.countDocuments({ ...memberFilter, role: "developer" }),
      User.countDocuments({
        ...memberFilter,
        professionalStatus: "pending"
      }),
      User.countDocuments({
        ...memberFilter,
        professionalStatus: "approved"
      })
    ]);

    return res.status(200).json({
      success: true,
      stats: {
        total,
        active,
        suspended,
        deactivated,
        unverified,
        agents,
        developers,
        pendingProfessionals,
        approvedProfessionals
      }
    });
  } catch (error) {
    next(error);
  }
}

export async function getAdminMember(req, res, next) {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid member ID."
      });
    }

    const member = await User.findOne({
      _id: id,
      role: { $in: MEMBER_ROLES }
    })
      .select(
        "firstName lastName email phone role professionalStatus accountStatus isEmailVerified createdAt updatedAt lastLoginAt"
      )
      .lean();

    if (!member) {
      return res.status(404).json({
        success: false,
        message: "Member not found."
      });
    }

    return res.status(200).json({
      success: true,
      member
    });
  } catch (error) {
    next(error);
  }
}

export async function updateAdminMemberRole(req, res, next) {
  const session = await mongoose.startSession();

  try {
    const { id } = req.params;
    const { role, professionalStatus, reason = "" } = req.body;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid member ID."
      });
    }

    if (!MEMBER_ROLES.includes(role)) {
      return res.status(400).json({
        success: false,
        message: "Role must be user, agent, or developer."
      });
    }

    const nextProfessionalStatus =
      role === "user" ? "not_applicable" : professionalStatus;

    if (!PROFESSIONAL_STATUSES.includes(nextProfessionalStatus)) {
      return res.status(400).json({
        success: false,
        message: "A valid professional approval status is required."
      });
    }

    if (role !== "user" && nextProfessionalStatus === "not_applicable") {
      return res.status(400).json({
        success: false,
        message: "Agents and developers must have a professional status."
      });
    }

    if (
      typeof reason !== "string" ||
      reason.trim().length > 1000
    ) {
      return res.status(400).json({
        success: false,
        message: "Reason must be text and cannot exceed 1000 characters."
      });
    }

    if (String(req.user._id) === id) {
      return res.status(403).json({
        success: false,
        message: "You cannot change your own member role."
      });
    }

    let updatedMember;
    let auditEntries = [];

    await session.withTransaction(async () => {
      const member = await User.findById(id).session(session);

      if (!member || !MEMBER_ROLES.includes(member.role)) {
        const error = new Error("Eligible member not found.");
        error.status = 404;
        throw error;
      }

      const previousRole = member.role;
      const previousProfessionalStatus =
        member.professionalStatus || "not_applicable";

      if (
        previousRole === role &&
        previousProfessionalStatus === nextProfessionalStatus
      ) {
        const error = new Error("No changes were made to this member.");
        error.status = 400;
        throw error;
      }

      member.role = role;
      member.professionalStatus = nextProfessionalStatus;

      // Invalidate existing sessions after permission changes.
      member.tokenVersion = (member.tokenVersion ?? 0) + 1;

      await member.save({ session });

      if (previousRole !== role) {
        auditEntries.push({
          admin: req.user._id,
          member: member._id,
          action: "role_changed",
          previousRole,
          newRole: role,
          reason: reason.trim()
        });
      }

      if (previousProfessionalStatus !== nextProfessionalStatus) {
        auditEntries.push({
          admin: req.user._id,
          member: member._id,
          action: "professional_status_updated",
          previousProfessionalStatus,
          newProfessionalStatus: nextProfessionalStatus,
          reason: reason.trim()
        });
      }

      if (auditEntries.length) {
        await AdminMemberAudit.create(auditEntries, { session, ordered: true  });
      }

      updatedMember = {
        _id: member._id,
        firstName: member.firstName,
        lastName: member.lastName,
        email: member.email,
        role: member.role,
        professionalStatus: member.professionalStatus,
        accountStatus: member.accountStatus
      };
    });

    return res.status(200).json({
      success: true,
      message: "Member role and professional status updated successfully. The member must sign in again.",
      member: updatedMember
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        success: false,
        message: error.message
      });
    }

    next(error);
  } finally {
    await session.endSession();
  }
}

export async function updateAdminMemberStatus(req, res, next) {
  const session = await mongoose.startSession();

  try {
    const { id } = req.params;
    const { accountStatus, reason = "" } = req.body;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid member ID."
      });
    }

    if (!["active", "suspended"].includes(accountStatus)) {
      return res.status(400).json({
        success: false,
        message: "Only active or suspended status can be assigned."
      });
    }

    if (typeof reason !== "string" || reason.trim().length > 1000) {
      return res.status(400).json({
        success: false,
        message: "The reason must be text and cannot exceed 1000 characters."
      });
    }

    if (String(req.user._id) === id) {
      return res.status(403).json({
        success: false,
        message: "You cannot change your own account status."
      });
    }

    let updatedMember;

    await session.withTransaction(async () => {
      const member = await User.findById(id)
        .select("firstName lastName email role accountStatus tokenVersion")
        .session(session);

      if (!member || !MEMBER_ROLES.includes(member.role)) {
        const error = new Error("Eligible member not found.");
        error.status = 404;
        throw error;
      }

      if (member.accountStatus === accountStatus) {
        const error = new Error(
          `This member is already ${accountStatus}.`
        );
        error.status = 400;
        throw error;
      }

      const previousStatus = member.accountStatus;

      member.accountStatus = accountStatus;
      member.tokenVersion = (member.tokenVersion ?? 0) + 1;

      await member.save({ session });

      await AdminMemberAudit.create(
        [
          {
            admin: req.user._id,
            member: member._id,
            action:
              accountStatus === "suspended"
                ? "suspended"
                : "reactivated",
            previousStatus,
            newStatus: accountStatus,
            reason: reason.trim()
          }
        ],
        { session }
      );

      updatedMember = {
        _id: member._id,
        firstName: member.firstName,
        lastName: member.lastName,
        email: member.email,
        role: member.role,
        professionalStatus: member.professionalStatus,
        accountStatus: member.accountStatus
      };
    });

    return res.status(200).json({
      success: true,
      message: `Member account ${accountStatus} successfully.`,
      member: updatedMember
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        success: false,
        message: error.message
      });
    }

    next(error);
  } finally {
    await session.endSession();
  }
}

export async function getAdminMemberAuditHistory(req, res, next) {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid member ID."
      });
    }

    const memberExists = await User.exists({
      _id: id,
      role: { $in: MEMBER_ROLES }
    });

    if (!memberExists) {
      return res.status(404).json({
        success: false,
        message: "Member not found."
      });
    }

    const page = Math.max(
      1,
      Number.parseInt(req.query.page, 10) || 1
    );

    const limit = Math.min(
      50,
      Math.max(1, Number.parseInt(req.query.limit, 10) || 10)
    );

    const filter = { member: id };

    const [records, total] = await Promise.all([
      AdminMemberAudit.find(filter)
        .populate("admin", "firstName lastName email")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      AdminMemberAudit.countDocuments(filter)
    ]);

    const totalPages = Math.ceil(total / limit);

    return res.status(200).json({
      success: true,
      data: records,
      pagination: {
        total,
        page,
        limit,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1
      }
    });
  } catch (error) {
    next(error);
  }
}



