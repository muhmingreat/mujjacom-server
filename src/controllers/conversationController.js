
import mongoose from "mongoose";

import Conversation from "../models/Conversation.js";
import Message from "../models/Message.js";
import Property from "../models/Property.js";
import Estate from "../models/Estate.js";
import PropertyAssignment from "../models/PropertyAssignment.js";
import EstateAssignment from "../models/EstateAssignment.js";
import User from "../models/User.js";

import {
  getIO,
  conversationRoom,
  userRoom
} from "../socket/socketServer.js";

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

const isManagement = (user) =>
  ["admin", "superadmin"].includes(user?.role);

const getParticipant = (conversation, userId) =>
  conversation.participants.find(
    (participant) =>
      participant.user.toString() === userId.toString()
  );

function addParticipant(conversation, user) {
  if (getParticipant(conversation, user._id)) return false;

  conversation.participants.push({
    user: user._id,
    roleAtJoin: user.role,
    lastReadAt: new Date(),
    unreadCount: 0
  });

  return true;
}

async function resolveRecipient(entityType, entity) {
  let assignment = null;
  let professionalRole = null;

  if (entityType === "property") {
    assignment = await PropertyAssignment.findOne({
      property: entity._id,
      status: "active"
    }).populate(
      "agent",
      "firstName lastName role professionalStatus accountStatus"
    );

    professionalRole = "agent";
  }

  if (entityType === "estate") {
    assignment = await EstateAssignment.findOne({
      estate: entity._id,
      status: "active"
    }).populate(
      "developer",
      "firstName lastName role professionalStatus accountStatus"
    );

    professionalRole = "developer";
  }

  const professional =
    assignment?.[
      professionalRole === "agent" ? "agent" : "developer"
    ];

  if (
    professional &&
    professional.role === professionalRole &&
    professional.professionalStatus === "approved" &&
    professional.accountStatus === "active"
  ) {
    return {
      assignedTo: professional._id,
      assignedRole: professionalRole
    };
  }

  return {
    assignedTo: null,
    assignedRole: "management"
  };
}

function emitToConversation(conversation, event, payload) {
  const io = getIO();

  io.to(conversationRoom(conversation._id.toString()))
    .emit(event, payload);
}

function emitConversationNotifications(
  conversation,
  event,
  payload,
  excludedUserId = null
) {
  const io = getIO();
  const excluded = excludedUserId?.toString();

  const notifiedUsers = new Set();

  for (const participant of conversation.participants) {
    const participantId = participant.user.toString();

    if (
      participantId !== excluded &&
      !notifiedUsers.has(participantId)
    ) {
      notifiedUsers.add(participantId);

      io.to(userRoom(participantId)).emit(event, payload);
    }
  }

  // Shared management inbox for conversations not assigned
  // to an individual agent or developer.
//   if (conversation.assignedRole === "management") {
    io.to("management:inbox").emit(event, payload);
//   }
}

async function findConversationAccess(conversationId, user) {
  if (!isValidId(conversationId)) return null;

  const conversation = await Conversation.findById(conversationId);

  if (!conversation) return null;

  if (isManagement(user)) {
    const added = addParticipant(conversation, user);

    if (added) {
      await conversation.save();
    }

    return conversation;
  }

  const userId = user._id.toString();

  if (conversation.customer.toString() === userId) {
    return conversation;
  }

  if (
    conversation.assignedTo &&
    conversation.assignedTo.toString() === userId &&
    ["agent", "developer"].includes(conversation.assignedRole)
  ) {
    const professional = await User.findOne({
      _id: user._id,
      role: conversation.assignedRole,
      professionalStatus: "approved",
      accountStatus: "active"
    }).select("_id");

    return professional ? conversation : null;
  }

  return null;
}

function conversationResponse(conversation) {
  return conversation.populate([
    {
      path: "customer",
      select: "firstName lastName email phone role"
    },
    {
      path: "assignedTo",
      select: "firstName lastName email phone role"
    },
    {
      path: "property",
      select: "title slug location status"
    },
    {
      path: "estate",
      select: "name slug location publicationStatus"
    },
    {
      path: "lastMessage",
      select: "body sender senderRole messageType createdAt"
    },
    {
      path: "participants.user",
      select: "firstName lastName role"
    }
  ]);
}

// CREATE CONVERSATION

export async function createConversation(req, res, next) {
  let conversation = null;

  try {
    const customer = req.user;

    if (customer.role !== "user") {
      return res.status(403).json({
        success: false,
        message: "Only customer accounts can start a conversation."
      });
    }

    const {
      entityType,
      propertyId,
      estateId,
      subject,
      message
    } = req.body;

    if (!["general", "property", "estate"].includes(entityType)) {
      return res.status(400).json({
        success: false,
        message: "Select a valid conversation type."
      });
    }

    if (!subject?.trim() || subject.trim().length > 180) {
      return res.status(400).json({
        success: false,
        message: "A subject between 1 and 180 characters is required."
      });
    }

    if (!message?.trim() || message.trim().length > 5000) {
      return res.status(400).json({
        success: false,
        message: "Your first message must contain 1 to 5000 characters."
      });
    }

    let property = null;
    let estate = null;

    if (entityType === "property") {
      if (!isValidId(propertyId)) {
        return res.status(400).json({
          success: false,
          message: "A valid property is required."
        });
      }

      property = await Property.findOne({
        _id: propertyId,
        status: "published"
      }).select("_id title");

      if (!property) {
        return res.status(404).json({
          success: false,
          message: "This property is unavailable for enquiries."
        });
      }
    }

    if (entityType === "estate") {
      if (!isValidId(estateId)) {
        return res.status(400).json({
          success: false,
          message: "A valid estate is required."
        });
      }

      estate = await Estate.findOne({
        _id: estateId,
        publicationStatus: "published"
      }).select("_id name");

      if (!estate) {
        return res.status(404).json({
          success: false,
          message: "This estate is unavailable for enquiries."
        });
      }
    }

    const recipient =
      entityType === "general"
        ? {
            assignedTo: null,
            assignedRole: "management"
          }
        : await resolveRecipient(
            entityType,
            property || estate
          );

    const existingFilter = {
      customer: customer._id,
      entityType,
      subject: subject.trim(),
      status: { $in: ["open", "pending"] }
    };

    if (entityType === "property") {
      existingFilter.property = property._id;
    }

    if (entityType === "estate") {
      existingFilter.estate = estate._id;
    }

    const existing = await Conversation.findOne(existingFilter);

    if (existing) {
      return res.status(409).json({
        success: false,
        message: "You already have an open conversation about this subject.",
        conversationId: existing._id
      });
    }

    const participants = [
      {
        user: customer._id,
        roleAtJoin: customer.role,
        lastReadAt: new Date(),
        unreadCount: 0
      }
    ];

    if (recipient.assignedTo) {
      participants.push({
        user: recipient.assignedTo,
        roleAtJoin: recipient.assignedRole,
        unreadCount: 1
      });
    }

    conversation = await Conversation.create({
      subject: subject.trim(),
      entityType,
      property: property?._id || null,
      estate: estate?._id || null,
      customer: customer._id,
      assignedTo: recipient.assignedTo,
      assignedRole: recipient.assignedRole,
      participants,
      status: "open",
      lastMessageAt: new Date()
    });

    let firstMessage;

    try {
      firstMessage = await Message.create({
        conversation: conversation._id,
        sender: customer._id,
        senderRole: customer.role,
        body: message.trim(),
        messageType: "text",
        readBy: [
          {
            user: customer._id,
            readAt: new Date()
          }
        ]
      });
    } catch (error) {
      await Conversation.findByIdAndDelete(conversation._id);
      throw error;
    }

    conversation.lastMessage = firstMessage._id;

    await conversation.save();

    await firstMessage.populate(
      "sender",
      "firstName lastName role"
    );

    const populated = await conversationResponse(conversation);

    const notification = {
      conversation: populated,
      message: firstMessage
    };

    emitConversationNotifications(
      conversation,
      "conversation:new",
      notification,
      customer._id
    );

    emitToConversation(
      conversation,
      "message:new",
      firstMessage
    );

    return res.status(201).json({
      success: true,
      message: "Your conversation has been created.",
      conversation: populated,
      firstMessage
    });
  } catch (error) {
    return next(error);
  }
}

// GET USER CONVERSATIONS

export async function getMyConversations(req, res, next) {
  try {
    const user = req.user;
    const filter = {};

    if (isManagement(user)) {
      // Management can oversee every conversation.
    } else if (user.role === "user") {
      filter.customer = user._id;
    } else if (["agent", "developer"].includes(user.role)) {
      if (
        user.professionalStatus !== "approved" ||
        user.accountStatus !== "active"
      ) {
        return res.status(403).json({
          success: false,
          message: "Your professional account is not approved and active."
        });
      }

      filter.assignedTo = user._id;
      filter.assignedRole = user.role;
    } else {
      return res.status(403).json({
        success: false,
        message: "You cannot access conversations."
      });
    }

    if (req.query.status) {
      if (
        !["open", "pending", "resolved", "closed"].includes(
          req.query.status
        )
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid conversation status."
        });
      }

      filter.status = req.query.status;
    }

    const conversations = await Conversation.find(filter)
      .sort({ lastMessageAt: -1, updatedAt: -1 })
      .limit(100);

    const populated = await Promise.all(
      conversations.map(conversationResponse)
    );

    return res.json({
      success: true,
      count: populated.length,
      conversations: populated
    });
  } catch (error) {
    return next(error);
  }
}

// GET CONVERSATION MESSAGES

export async function getConversationMessages(req, res, next) {
  try {
    const conversation = await findConversationAccess(
      req.params.conversationId,
      req.user
    );

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found or access denied."
      });
    }

    const page = Math.max(
      1,
      Number.parseInt(req.query.page, 10) || 1
    );

    const limit = Math.min(
      50,
      Math.max(1, Number.parseInt(req.query.limit, 10) || 30)
    );

    const messages = await Message.find({
      conversation: conversation._id
    })
      .populate("sender", "firstName lastName role")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();

    const total = await Message.countDocuments({
      conversation: conversation._id
    });

    return res.json({
      success: true,
      messages: messages.reverse(),
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    return next(error);
  }
}

// SEND MESSAGE

export async function sendConversationMessage(req, res, next) {
  try {
    const conversation = await findConversationAccess(
      req.params.conversationId,
      req.user
    );

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found or access denied."
      });
    }

    if (conversation.status === "closed") {
      return res.status(400).json({
        success: false,
        message: "This conversation is closed."
      });
    }

    const { message } = req.body;

    if (!message?.trim() || message.trim().length > 5000) {
      return res.status(400).json({
        success: false,
        message: "A message between 1 and 5000 characters is required."
      });
    }

    const sender = req.user;
    const now = new Date();

    // Persist before broadcasting.
    const newMessage = await Message.create({
      conversation: conversation._id,
      sender: sender._id,
      senderRole: sender.role,
      body: message.trim(),
      messageType: "text",
      readBy: [
        {
          user: sender._id,
          readAt: now
        }
      ]
    });

    for (const participant of conversation.participants) {
      if (participant.user.toString() !== sender._id.toString()) {
        participant.unreadCount += 1;
      }
    }

    conversation.lastMessage = newMessage._id;
    conversation.lastMessageAt = now;
    conversation.status = "open";

    await conversation.save();

    await newMessage.populate(
      "sender",
      "firstName lastName role"
    );

    emitToConversation(
      conversation,
      "message:new",
      newMessage
    );

    emitConversationNotifications(
      conversation,
      "conversation:notification",
      {
        conversationId: conversation._id,
        message: newMessage,
        sender: {
          _id: sender._id,
          role: sender.role
        },
        lastMessageAt: now
      },
      sender._id
    );

    return res.status(201).json({
      success: true,
      message: "Message sent successfully.",
      data: newMessage
    });
  } catch (error) {
    return next(error);
  }
}

// MARK CONVERSATION AS READ

export async function markConversationRead(req, res, next) {
  try {
    const conversation = await findConversationAccess(
      req.params.conversationId,
      req.user
    );

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found or access denied."
      });
    }

    const userId = req.user._id;
    const now = new Date();

    const participant = getParticipant(conversation, userId);

    if (participant) {
      participant.unreadCount = 0;
      participant.lastReadAt = now;

      await conversation.save();
    }

    const result = await Message.updateMany(
      {
        conversation: conversation._id,
        sender: { $ne: userId },
        "readBy.user": { $ne: userId }
      },
      {
        $push: {
          readBy: {
            user: userId,
            readAt: now
          }
        }
      }
    );

    const receipt = {
      conversationId: conversation._id,
      userId: userId.toString(),
      readAt: now
    };

    emitToConversation(
      conversation,
      "conversation:read",
      receipt
    );

    emitConversationNotifications(
      conversation,
      "conversation:read",
      receipt,
      userId
    );

    return res.json({
      success: true,
      message: "Conversation marked as read.",
      modifiedMessages: result.modifiedCount
    });
  } catch (error) {
    return next(error);
  }
}

// UPDATE CONVERSATION STATUS

export async function updateConversationStatus(req, res, next) {
  try {
    if (!isManagement(req.user)) {
      return res.status(403).json({
        success: false,
        message: "Only management can change conversation status."
      });
    }

    const { status } = req.body;

    if (!["open", "pending", "resolved", "closed"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid conversation status."
      });
    }

    const conversation = await Conversation.findById(
      req.params.conversationId
    );

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found."
      });
    }

    addParticipant(conversation, req.user);

    conversation.status = status;
    conversation.closedAt =
      status === "closed" ? new Date() : null;

    conversation.closedBy =
      status === "closed" ? req.user._id : null;

    await conversation.save();

    const populated = await conversationResponse(conversation);

    const payload = {
      conversation: populated,
      status,
      updatedBy: req.user._id
    };

    emitToConversation(
      conversation,
      "conversation:status",
      payload
    );

    emitConversationNotifications(
      conversation,
      "conversation:status",
      payload
    );

    return res.json({
      success: true,
      message: "Conversation status updated.",
      conversation: populated
    });
  } catch (error) {
    return next(error);
  }
}

