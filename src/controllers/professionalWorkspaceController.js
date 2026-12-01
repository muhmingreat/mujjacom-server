import mongoose from "mongoose";
import User from "../models/User.js";
import Property from "../models/Property.js";
import Estate from "../models/Estate.js";
import Application from "../models/Application.js";
import PropertyAssignment from "../models/PropertyAssignment.js";
import EstateAssignment from "../models/EstateAssignment.js";

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

async function getApprovedProfessional(userId, role) {
  return User.findOne({
    _id: userId,
    role,
    professionalStatus: "approved",
    accountStatus: "active"
  }).select("_id firstName lastName email role professionalStatus");
}

// ADMIN: Assign a property to an approved agent.
export async function assignPropertyToAgent(req, res, next) {
  try {
    const { id: propertyId } = req.params;
    const { agentId, notes = "" } = req.body;

    if (!isValidId(propertyId) || !isValidId(agentId)) {
      return res.status(400).json({
        success: false,
        message: "A valid property and agent are required."
      });
    }

    if (typeof notes !== "string" || notes.length > 1000) {
      return res.status(400).json({
        success: false,
        message: "Assignment notes must not exceed 1000 characters."
      });
    }

    const [property, agent] = await Promise.all([
      Property.findById(propertyId).select("_id title status owner"),
      getApprovedProfessional(agentId, "agent")
    ]);

    if (!property) {
      return res.status(404).json({
        success: false,
        message: "Property not found."
      });
    }

    if (!agent) {
      return res.status(400).json({
        success: false,
        message: "The selected agent must be active and professionally approved."
      });
    }

    const existing = await PropertyAssignment.findOne({
      property: propertyId,
      status: "active"
    });

    if (existing) {
      if (existing.agent.toString() === agentId) {
        return res.json({
          success: true,
          message: "This agent is already assigned to the property.",
          assignment: existing
        });
      }

      return res.status(409).json({
        success: false,
        code: "PROPERTY_ALREADY_ASSIGNED",
        message: "Revoke the current agent assignment before assigning another agent."
      });
    }

    const assignment = await PropertyAssignment.create({
      property: propertyId,
      agent: agentId,
      assignedBy: req.user._id,
      notes: notes.trim()
    });

    const populated = await PropertyAssignment.findById(assignment._id)
      .populate("agent", "firstName lastName email")
      .populate("property", "title status");

    return res.status(201).json({
      success: true,
      message: "Agent assigned to property successfully.",
      assignment: populated
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This property already has an active agent assignment."
      });
    }

    next(error);
  }
}

// ADMIN: Revoke a property's active agent assignment.
export async function revokePropertyAgent(req, res, next) {
  try {
    const { id: propertyId } = req.params;

    if (!isValidId(propertyId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid property ID."
      });
    }

    const assignment = await PropertyAssignment.findOneAndUpdate(
      { property: propertyId, status: "active" },
      {
        $set: {
          status: "revoked",
          revokedAt: new Date(),
          revokedBy: req.user._id
        }
      },
      { new: true }
    );

    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: "No active agent assignment exists for this property."
      });
    }

    return res.json({
      success: true,
      message: "Agent assignment revoked successfully.",
      assignment
    });
  } catch (error) {
    next(error);
  }
}

// ADMIN: Assign an estate to an approved developer.
export async function assignEstateToDeveloper(req, res, next) {
  try {
    const { id: estateId } = req.params;
    const { developerId, notes = "" } = req.body;

    if (!isValidId(estateId) || !isValidId(developerId)) {
      return res.status(400).json({
        success: false,
        message: "A valid estate and developer are required."
      });
    }

    if (typeof notes !== "string" || notes.length > 1000) {
      return res.status(400).json({
        success: false,
        message: "Assignment notes must not exceed 1000 characters."
      });
    }

    const [estate, developer] = await Promise.all([
      Estate.findById(estateId).select("_id name publicationStatus createdBy"),
      getApprovedProfessional(developerId, "developer")
    ]);

    if (!estate) {
      return res.status(404).json({
        success: false,
        message: "Estate not found."
      });
    }

    if (!developer) {
      return res.status(400).json({
        success: false,
        message: "The selected developer must be active and professionally approved."
      });
    }

    const existing = await EstateAssignment.findOne({
      estate: estateId,
      status: "active"
    });

    if (existing) {
      if (existing.developer.toString() === developerId) {
        return res.json({
          success: true,
          message: "This developer is already assigned to the estate.",
          assignment: existing
        });
      }

      return res.status(409).json({
        success: false,
        code: "ESTATE_ALREADY_ASSIGNED",
        message: "Revoke the current developer assignment before assigning another developer."
      });
    }

    const assignment = await EstateAssignment.create({
      estate: estateId,
      developer: developerId,
      assignedBy: req.user._id,
      notes: notes.trim()
    });

    const populated = await EstateAssignment.findById(assignment._id)
      .populate("developer", "firstName lastName email")
      .populate("estate", "name publicationStatus");

    return res.status(201).json({
      success: true,
      message: "Developer assigned to estate successfully.",
      assignment: populated
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This estate already has an active developer assignment."
      });
    }

    next(error);
  }
}

// ADMIN: Revoke an estate's active developer assignment.
export async function revokeEstateDeveloper(req, res, next) {
  try {
    const { id: estateId } = req.params;

    if (!isValidId(estateId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid estate ID."
      });
    }

    const assignment = await EstateAssignment.findOneAndUpdate(
      { estate: estateId, status: "active" },
      {
        $set: {
          status: "revoked",
          revokedAt: new Date(),
          revokedBy: req.user._id
        }
      },
      { new: true }
    );

    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: "No active developer assignment exists for this estate."
      });
    }

    return res.json({
      success: true,
      message: "Developer assignment revoked successfully.",
      assignment
    });
  } catch (error) {
    next(error);
  }
}

// AGENT: Assigned properties and applications on those properties.
export async function getAgentWorkspace(req, res, next) {
  try {
    const assignments = await PropertyAssignment.find({
      agent: req.user._id,
      status: "active"
    })
      .populate({
        path: "property",
        populate: {
          path: "owner",
          select: "firstName lastName email phone"
        }
      })
      .sort({ createdAt: -1 });

    const properties = assignments
      .filter((item) => item.property)
      .map((item) => item.property);

    const propertyIds = properties.map((property) => property._id);

    const applications = propertyIds.length
      ? await Application.find({ property: { $in: propertyIds } })
          .populate("property", "title slug location price currency")
          .populate("applicant", "firstName lastName email phone")
          .sort({ createdAt: -1 })
      : [];

    return res.json({
      success: true,
      stats: {
        assignedProperties: properties.length,
        totalApplications: applications.length,
        pendingApplications: applications.filter(
          (item) => item.status === "pending"
        ).length,
        approvedApplications: applications.filter(
          (item) => item.status === "approved"
        ).length
      },
      properties,
      applications
    });
  } catch (error) {
    next(error);
  }
}

// DEVELOPER: Read assigned estates and construction information.
export async function getDeveloperWorkspace(req, res, next) {
  try {
    const assignments = await EstateAssignment.find({
      developer: req.user._id,
      status: "active"
    })
      .populate("estate")
      .sort({ createdAt: -1 });

    const estates = assignments
      .filter((item) => item.estate)
      .map((item) => item.estate);

    return res.json({
      success: true,
      stats: {
        assignedEstates: estates.length,
        underConstruction: estates.filter(
          (item) => item.developmentStatus === "under_construction"
        ).length,
        completed: estates.filter(
          (item) => item.developmentStatus === "completed"
        ).length,
        paused: estates.filter(
          (item) => item.developmentStatus === "paused"
        ).length
      },
      estates
    });
  } catch (error) {
    next(error);
  }
}