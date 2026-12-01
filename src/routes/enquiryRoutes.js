
import { Router } from "express";
import { rateLimit } from "express-rate-limit";

import {
  createPropertyEnquiry,
  createEstateEnquiry,
} from "../controllers/enquiryController.js";

const router = Router();

const enquiryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many enquiries. Please try again in 15 minutes.",
  },
});

router.post("/property/:propertyId", enquiryLimiter, createPropertyEnquiry);
router.post("/estate/:slug", enquiryLimiter, createEstateEnquiry);

export default router;
