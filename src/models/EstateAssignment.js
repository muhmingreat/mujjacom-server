import mongoose from "mongoose";

const estateAssignmentSchema = new mongoose.Schema(
  {
    estate: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Estate",
      required: true,
      index: true
    },
    developer: {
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

estateAssignmentSchema.index(
  { estate: 1, status: 1 },
  {
    unique: true,
    partialFilterExpression: { status: "active" }
  }
);

estateAssignmentSchema.index({ developer: 1, status: 1 });

export default mongoose.model(
  "EstateAssignment",
  estateAssignmentSchema
);