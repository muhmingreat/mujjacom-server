import { authorizeRoles } from "./authMiddleware.js";

export function requireApprovedProfessional(...roles) {
  const checkRole = authorizeRoles(...roles);

  return (req, res, next) => {
    checkRole(req, res, (error) => {
      if (error) return next(error);

      if (req.user.professionalStatus !== "approved") {
        return res.status(403).json({
          success: false,
          code: "PROFESSIONAL_APPROVAL_REQUIRED",
          message:
            "Your professional account must be approved before accessing this workspace."
        });
      }

      next();
    });
  };
}