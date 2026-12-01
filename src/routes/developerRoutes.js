import { Router } from "express";
import { authenticate } from "../middleware/authMiddleware.js";
import { requireApprovedProfessional } from "../middleware/requireApprovedProfessional.js";
import { getDeveloperWorkspace } from "../controllers/professionalWorkspaceController.js";

const router = Router();

router.use(authenticate);
router.use(requireApprovedProfessional("developer"));

router.get("/workspace", getDeveloperWorkspace);

export default router;