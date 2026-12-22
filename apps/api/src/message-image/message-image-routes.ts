import { Router } from "express";
import { getMessageImage } from "./message-image-controllers.ts";
import { getMessageImageValidators } from "./message-image-validators.ts";
import { handleValidationErrors } from "../middleware/validation-error-middleware.ts";

const router = Router();

// No login: the signed, expiring URL is the permission, and only members of
// the conversation are given it. That lets <img> load it cross-site.
router.get(
  "/:fileName",
  getMessageImageValidators,
  handleValidationErrors,
  getMessageImage,
);

export default router;
