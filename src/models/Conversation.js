
import mongoose from "mongoose";

const conversationParticipantSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    roleAtJoin: {
      type: String,
      enum: ["user", "agent", "developer", "admin", "superadmin"],
      required: true,
    },
    lastReadAt: {
      type: Date,
      default: null,
    },
    unreadCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { _id: false }
);

const conversationSchema = new mongoose.Schema(
  {
    subject: {
      type: String,
      trim: true,
      required: true,
      maxlength: 180,
    },

    entityType: {
      type: String,
      enum: ["general", "property", "estate"],
      default: "general",
      required: true,
      index: true,
    },

    property: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Property",
      default: null,
      index: true,
    },

    estate: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Estate",
      default: null,
      index: true,
    },

    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },

    assignedRole: {
      type: String,
      enum: ["agent", "developer", "management"],
      required: true,
      index: true,
    },

    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    participants: {
      type: [conversationParticipantSchema],
      default: [],
    },

    lastMessage: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Message",
      default: null,
    },

    lastMessageAt: {
      type: Date,
      default: null,
      index: true,
    },

    status: {
      type: String,
      enum: ["open", "pending", "resolved", "closed"],
      default: "open",
      index: true,
    },

    closedAt: {
      type: Date,
      default: null,
    },

    closedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true }
);

conversationSchema.pre("validate", function () {
  if (this.entityType === "property") {
    if (!this.property) {
      this.invalidate("property", "A property is required.");
    }

    if (this.estate) {
      this.invalidate(
        "estate",
        "A property conversation cannot also reference an estate."
      );
    }
  }

  if (this.entityType === "estate") {
    if (!this.estate) {
      this.invalidate("estate", "An estate is required.");
    }

    if (this.property) {
      this.invalidate(
        "property",
        "An estate conversation cannot also reference a property."
      );
    }
  }

  if (this.entityType === "general" && (this.property || this.estate)) {
    this.invalidate(
      "entityType",
      "A general conversation cannot reference a property or estate."
    );
  }

  if (
    this.assignedRole === "management" &&
    this.assignedTo
  ) {
    // Management assignment may be assigned to a specific administrator.
    // A null assignedTo represents the shared management inbox.
  }

  if (
    this.assignedRole === "agent" &&
    !this.assignedTo
  ) {
    this.invalidate(
      "assignedTo",
      "An agent conversation requires an assigned agent."
    );
  }

  if (
    this.assignedRole === "developer" &&
    !this.assignedTo
  ) {
    this.invalidate(
      "assignedTo",
      "A developer conversation requires an assigned developer."
    );
  }
});

conversationSchema.index({ customer: 1, updatedAt: -1 });
conversationSchema.index({ assignedTo: 1, status: 1, lastMessageAt: -1 });
conversationSchema.index({ assignedRole: 1, status: 1, lastMessageAt: -1 });
conversationSchema.index({ "participants.user": 1, lastMessageAt: -1 });

export default mongoose.model("Conversation", conversationSchema);
