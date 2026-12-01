import mongoose from "mongoose";

const propertyAssignmentSchema = new mongoose.Schema(
  {
    property: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Property",
      required: true,
      index: true
    },
    agent: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    status: {
      type: String,
      enum: ["active", "revoked"],
      default: "active",
      index: true
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: ""
    },
    revokedAt: {
      type: Date,
      default: null
    },
    revokedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    }
  },
  { timestamps: true }
);

propertyAssignmentSchema.index(
  { property: 1, status: 1 },
  {
    unique: true,
    partialFilterExpression: { status: "active" }
  }
);

propertyAssignmentSchema.index({ agent: 1, status: 1 });

export default mongoose.model(
  "PropertyAssignment",
  propertyAssignmentSchema
);