
import mongoose from "mongoose";

import Property from "../models/Property.js";
import Estate from "../models/Estate.js";
import User from "../models/User.js";
import PropertyAssignment from "../models/PropertyAssignment.js";
import EstateAssignment from "../models/EstateAssignment.js";
import Enquiry from "../models/Enquiry.js";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateVisitor(data = {}) {
  const visitorName = String(data.name || "").trim();
  const visitorEmail = String(data.email || "").trim().toLowerCase();
  const visitorPhone = String(data.phone || "").trim();
  const message = String(data.message || "").trim();

  if (!visitorName || visitorName.length > 120) {
    return { error: "Enter your name (maximum 120 characters)." };
  }

  if (
    !visitorEmail ||
    visitorEmail.length > 254 ||
    !emailPattern.test(visitorEmail)
  ) {
    return { error: "Enter a valid email address." };
  }

  if (!visitorPhone || visitorPhone.length > 30) {
    return { error: "Enter a valid phone number." };
  }

  if (!message || message.length > 3000) {
    return { error: "Enter a message (maximum 3000 characters)." };
  }

  return {
    value: { visitorName, visitorEmail, visitorPhone, message },
  };
}

async function findApprovedProfessional(id, role) {
  if (!id) return null;

  return User.findOne({
    _id: id,
    role,
    professionalStatus: "approved",
    accountStatus: "active",
  }).select("_id");
}

export async function createPropertyEnquiry(req, res, next) {
  try {
    const { propertyId } = req.params;

    if (!mongoose.isValidObjectId(propertyId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid property reference.",
      });
    }

    const validation = validateVisitor(req.body);

    if (validation.error) {
      return res.status(400).json({
        success: false,
        message: validation.error,
      });
    }

    const property = await Property.findOne({
      _id: propertyId,
      status: "published",
    }).select("_id");

    if (!property) {
      return res.status(404).json({
        success: false,
        message: "This property is not available for enquiries.",
      });
    }

    const assignment = await PropertyAssignment.findOne({
      property: property._id,
      status: "active",
    }).select("agent");

    const agent = await findApprovedProfessional(
      assignment?.agent,
      "agent",
    );

    const enquiry = await Enquiry.create({
      entityType: "property",
      property: property._id,
      assignedAgent: agent?._id || null,
      ...validation.value,
    });

    return res.status(201).json({
      success: true,
      message: "Your property enquiry has been submitted successfully.",
      data: { id: enquiry._id },
    });
  } catch (error) {
    next(error);
  }
}

export async function createEstateEnquiry(req, res, next) {
  try {
    const { slug } = req.params;

    const validation = validateVisitor(req.body);

    if (validation.error) {
      return res.status(400).json({
        success: false,
        message: validation.error,
      });
    }

    const estate = await Estate.findOne({
      slug: String(slug || "").toLowerCase(),
      publicationStatus: "published",
    }).select("_id");

    if (!estate) {
      return res.status(404).json({
        success: false,
        message: "This estate is not available for enquiries.",
      });
    }

    const assignment = await EstateAssignment.findOne({
      estate: estate._id,
      status: "active",
    }).select("developer");

    const developer = await findApprovedProfessional(
      assignment?.developer,
      "developer",
    );

    const enquiry = await Enquiry.create({
      entityType: "estate",
      estate: estate._id,
      assignedDeveloper: developer?._id || null,
      ...validation.value,
    });

    return res.status(201).json({
      success: true,
      message: "Your estate enquiry has been submitted successfully.",
      data: { id: enquiry._id },
    });
  } catch (error) {
    next(error);
  }
}
