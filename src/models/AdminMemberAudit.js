
import mongoose from "mongoose";

const adminMemberAuditSchema = new mongoose.Schema(
  {
    admin: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },

    member: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },

    action: {
      type: String,
      enum: [
        "suspended",
        "reactivated",
        "role_changed",
        "professional_status_updated"
      ],
      required: true
    },

    previousStatus: {
      type: String,
      enum: ["active", "suspended"],
      required: false
    },

    newStatus: {
      type: String,
      enum: ["active", "suspended"],
      required: false
    },

    previousRole: {
      type: String,
      enum: ["user", "agent", "developer"]
    },

    newRole: {
      type: String,
      enum: ["user", "agent", "developer"]
    },

    previousProfessionalStatus: {
      type: String,
      enum: ["not_applicable", "pending", "approved", "rejected"]
    },

    newProfessionalStatus: {
      type: String,
      enum: ["not_applicable", "pending", "approved", "rejected"]
    },

    reason: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: ""
    }
  },
  {
    timestamps: true
  }
);

adminMemberAuditSchema.index({ member: 1, createdAt: -1 });
adminMemberAuditSchema.index({ admin: 1, createdAt: -1 });

export default mongoose.model("AdminMemberAudit", adminMemberAuditSchema);



// import mongoose from "mongoose";

// const adminMemberAuditSchema = new mongoose.Schema(
//   {
//     admin: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "User",
//       required: true,
//       index: true
//     },

//     member: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "User",
//       required: true,
//       index: true
//     },

//     action: {
//       type: String,
//       enum: ["suspended", "reactivated"],
//       required: true
//     },

//     previousStatus: {
//       type: String,
//       enum: ["active", "suspended"],
//       required: true
//     },

//     newStatus: {
//       type: String,
//       enum: ["active", "suspended"],
//       required: true
//     },

//     reason: {
//       type: String,
//       trim: true,
//       maxlength: 1000,
//       default: ""
//     }
//   },
//   {
//     timestamps: true
//   }
// );

// adminMemberAuditSchema.index({ member: 1, createdAt: -1 });
// adminMemberAuditSchema.index({ admin: 1, createdAt: -1 });

// export default mongoose.model(
//   "AdminMemberAudit",
//   adminMemberAuditSchema
// );