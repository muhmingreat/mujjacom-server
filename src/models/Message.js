
import mongoose from "mongoose";

const messageAttachmentSchema = new mongoose.Schema(
  {
    fileName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },

    mimeType: {
      type: String,
      required: true,
      maxlength: 120,
    },

    size: {
      type: Number,
      required: true,
      min: 1,
    },

    publicId: {
      type: String,
      required: true,
      select: false,
    },

    resourceType: {
      type: String,
      enum: ["image", "raw"],
      required: true,
    },

    format: {
      type: String,
      required: true,
      maxlength: 20,
    },
  },
  { _id: true }
);

const messageReadSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    readAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const messageSchema = new mongoose.Schema(
  {
    conversation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
      index: true,
    },

    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    senderRole: {
      type: String,
      enum: ["user", "agent", "developer", "admin", "superadmin"],
      required: true,
    },

    body: {
      type: String,
      trim: true,
      maxlength: 5000,
      default: "",
    },

    attachments: {
      type: [messageAttachmentSchema],
      default: [],
    },

    messageType: {
      type: String,
      enum: ["text", "system"],
      default: "text",
    },

    readBy: {
      type: [messageReadSchema],
      default: [],
    },
  },
  { timestamps: true }
);

messageSchema.pre("validate", function () {
  if (
    this.messageType === "text" &&
    !this.body?.trim() &&
    (!this.attachments || this.attachments.length === 0)
  ) {
    this.invalidate(
      "body",
      "A message must contain text or an attachment."
    );
  }

  if (this.attachments?.length > 5) {
    this.invalidate(
      "attachments",
      "A message cannot contain more than five attachments."
    );
  }

  if (this.messageType === "system" && this.attachments?.length) {
    this.invalidate(
      "attachments",
      "System messages cannot contain attachments."
    );
  }
});

messageSchema.index({ conversation: 1, createdAt: -1 });
messageSchema.index({ sender: 1, createdAt: -1 });

export default mongoose.model("Message", messageSchema);
