
import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";

import { env } from "../config/env.js";
import User from "../models/User.js";
import Conversation from "../models/Conversation.js";

let io;

const conversationRoom = (conversationId) =>
  `conversation:${conversationId}`;

const userRoom = (userId) =>
  `user:${userId}`;

function isManagement(user) {
  return ["admin", "superadmin"].includes(user?.role);
}

async function canAccessConversation(conversation, user) {
  if (!conversation || !user) return false;

  // Management has oversight of every conversation.
  if (isManagement(user)) return true;

  // Customers can access only their own conversations.
  if (
    user.role === "user" &&
    conversation.customer.toString() === user._id.toString()
  ) {
    return true;
  }

  // Professionals must be approved, active and assigned.
  if (
    ["agent", "developer"].includes(user.role) &&
    conversation.assignedTo?.toString() === user._id.toString() &&
    conversation.assignedRole === user.role &&
    user.professionalStatus === "approved" &&
    user.accountStatus === "active"
  ) {
    return true;
  }

  return false;
}

export function initializeSocket(httpServer) {
  const allowedOrigins = env.clientOrigin
    .split(",")
    .map((origin) => origin.trim());

  io = new Server(httpServer, {
    cors: {
      origin: allowedOrigins,
      credentials: true,
      methods: ["GET", "POST"]
    }
  });

  // Authenticate every socket connection using the existing JWT.
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;

      if (!token) {
        return next(new Error("Authentication required."));
      }

      const decoded = jwt.verify(token, env.jwtSecret, {
        algorithms: ["HS256"],
        issuer: "amanah-estates-api",
        audience: "amanah-estates-client"
      });

      const user = await User.findById(decoded.sub);

      if (!user || user.accountStatus !== "active") {
        return next(new Error("Your account is unavailable."));
      }

      if (
        (decoded.tokenVersion ?? 0) !==
        (user.tokenVersion ?? 0)
      ) {
        return next(new Error("Your session has expired."));
      }

      if (
        ["agent", "developer"].includes(user.role) &&
        user.professionalStatus !== "approved"
      ) {
        return next(new Error("Professional approval required."));
      }

      socket.data.user = {
        _id: user._id.toString(),
        role: user.role,
        professionalStatus: user.professionalStatus,
        accountStatus: user.accountStatus
      };

      next();
    } catch {
      next(new Error("Invalid or expired authentication token."));
    }
  });

  io.on("connection", (socket) => {
    const user = socket.data.user;

    // Private room for notifications to this particular user.
    socket.join(userRoom(user._id));

    if (["admin", "superadmin"].includes(user.role)) {
  socket.join("management:inbox");
}

    if (isManagement(user)) {
  socket.join("management:inbox");
}

    console.log(
      `Chat socket connected: ${user.role} (${user._id})`
    );

    socket.on("conversation:join", async (conversationId, callback) => {
      try {
        if (!mongoose.isValidObjectId(conversationId)) {
          return callback?.({
            success: false,
            message: "Invalid conversation."
          });
        }

        const conversation = await Conversation.findById(
          conversationId
        );

        const allowed = await canAccessConversation(
          conversation,
          user
        );

        if (!allowed) {
          return callback?.({
            success: false,
            message: "You cannot access this conversation."
          });
        }

        socket.join(conversationRoom(conversationId));

        callback?.({
          success: true,
          conversationId
        });
      } catch (error) {
        console.error("Socket conversation join error:", error);

        callback?.({
          success: false,
          message: "Unable to join conversation."
        });
      }
    });

    socket.on("conversation:leave", (conversationId) => {
      if (mongoose.isValidObjectId(conversationId)) {
        socket.leave(conversationRoom(conversationId));
      }
    });

    socket.on("typing:start", async (conversationId) => {
      try {
        if (!mongoose.isValidObjectId(conversationId)) return;

        const conversation = await Conversation.findById(
          conversationId
        );

        if (!(await canAccessConversation(conversation, user))) {
          return;
        }

        socket.to(conversationRoom(conversationId)).emit(
          "typing:update",
          {
            conversationId,
            userId: user._id,
            role: user.role,
            isTyping: true
          }
        );
      } catch (error) {
        console.error("Typing event error:", error);
      }
    });

    socket.on("typing:stop", async (conversationId) => {
      try {
        if (!mongoose.isValidObjectId(conversationId)) return;

        const conversation = await Conversation.findById(
          conversationId
        );

        if (!(await canAccessConversation(conversation, user))) {
          return;
        }

        socket.to(conversationRoom(conversationId)).emit(
          "typing:update",
          {
            conversationId,
            userId: user._id,
            role: user.role,
            isTyping: false
          }
        );
      } catch (error) {
        console.error("Typing event error:", error);
      }
    });

    socket.on("disconnect", (reason) => {
      console.log(
        `Chat socket disconnected: ${user._id} (${reason})`
      );
    });
  });

  return io;
}

export function getIO() {
  if (!io) {
    throw new Error("Socket.IO has not been initialized.");
  }

  return io;
}

export { conversationRoom, userRoom };
