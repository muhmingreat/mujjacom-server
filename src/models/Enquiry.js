
import mongoose from "mongoose";

const enquirySchema = new mongoose.Schema(
  {
    entityType: {
      type: String,
      enum: ["property", "estate"],
      required: true,
      index: true,
    },
    property: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Property",
      default: null,
    },
    estate: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Estate",
      default: null,
    },
    assignedAgent: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    assignedDeveloper: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    visitorName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    visitorEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
    },
    visitorPhone: {
      type: String,
      required: true,
      trim: true,
      maxlength: 30,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 3000,
    },
    status: {
      type: String,
      enum: ["new", "contacted", "in_progress", "closed"],
      default: "new",
      index: true,
    },
  },
  { timestamps: true },
);

enquirySchema.pre("validate", function () {
  if (this.entityType === "property" && !this.property) {
    this.invalidate("property", "A property is required.");
  }

  if (this.entityType === "estate" && !this.estate) {
    this.invalidate("estate", "An estate is required.");
  }
});

enquirySchema.index({ assignedAgent: 1, createdAt: -1 });
enquirySchema.index({ assignedDeveloper: 1, createdAt: -1 });

export default mongoose.model("Enquiry", enquirySchema);
