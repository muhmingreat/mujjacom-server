
import { Router } from "express";
import { getAdminAnalytics } from "../controllers/adminAnalyticsController.js";
import {
  authenticate,
  authorizeRoles
} from "../middleware/authMiddleware.js";

const router = Router();

router.use(authenticate);
router.use(authorizeRoles("admin", "superadmin"));

router.get("/", getAdminAnalytics);

export default router;
