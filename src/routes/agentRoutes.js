import { Router } from "express";
import { authenticate } from "../middleware/authMiddleware.js";
import { requireApprovedProfessional } from "../middleware/requireApprovedProfessional.js";
import { getAgentWorkspace } from "../controllers/professionalWorkspaceController.js";

const router = Router();

router.use(authenticate);
router.use(requireApprovedProfessional("agent"));

router.get("/workspace", getAgentWorkspace);

export default router;