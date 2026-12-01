
import { Router } from "express";

import {
  getAdminDashboardStats
} from "../controllers/adminDashboardController.js";

import {
  authenticate,
  authorizeRoles
} from "../middleware/authMiddleware.js";

const router = Router();

router.use(authenticate);
router.use(authorizeRoles("admin", "superadmin"));

router.get("/stats", getAdminDashboardStats);

export default router;
