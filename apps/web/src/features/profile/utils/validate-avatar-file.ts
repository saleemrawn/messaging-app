import {
  BYTES_PER_MB,
  toAcceptAttribute,
  validateImageFile,
  type ImageFileRules,
} from "../../../shared/utils/validate-image-file.ts";

const AVATAR_MAX_BYTES = 4 * BYTES_PER_MB;
const AVATAR_SIZE_PX = 320;

// Same limits as the API, checked first so the user gets instant feedback.
const AVATAR_RULES: ImageFileRules = {
  types: ["image/jpeg", "image/png"],
  extensions: [".jpg", ".jpeg", ".png"],
  maxBytes: AVATAR_MAX_BYTES,
  unsupportedMessage: "Image must be a JPG or PNG file",
};
// For <input type="file" accept>.
const AVATAR_ACCEPT = toAcceptAttribute(AVATAR_RULES);

// A user-facing reason the file can't be used, or null when it's fine.
function validateAvatarFile(file: File): string | null {
  return validateImageFile(file, AVATAR_RULES);
}

export {
  AVATAR_ACCEPT,
  AVATAR_MAX_BYTES,
  AVATAR_SIZE_PX,
  validateAvatarFile,
};
