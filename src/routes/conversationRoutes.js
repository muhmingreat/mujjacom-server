
import { Router } from "express";
import { rateLimit } from "express-rate-limit";

import { authenticate } from "../middleware/authMiddleware.js";

import {
  createConversation,
  getMyConversations,
  getConversationMessages,
  sendConversationMessage,
  markConversationRead,
  updateConversationStatus,
} from "../controllers/conversationController.js";

const router = Router();

const messageLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many messaging requests. Please try again later.",
  },
});

router.use(authenticate);

router.post("/", messageLimiter, createConversation);
router.get("/", getMyConversations);

router.get("/:conversationId/messages", getConversationMessages);
router.post("/:conversationId/messages", messageLimiter, sendConversationMessage);

router.patch("/:conversationId/read", markConversationRead);
router.patch("/:conversationId/status", updateConversationStatus);

export default router;
