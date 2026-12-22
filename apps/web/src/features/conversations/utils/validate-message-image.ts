import {
  BYTES_PER_MB,
  toAcceptAttribute,
  validateImageFile,
  type ImageFileRules,
} from "../../../shared/utils/validate-image-file.ts";

const MESSAGE_IMAGE_MAX_BYTES = 10 * BYTES_PER_MB;

// Same limits as the API, checked first so the user gets instant feedback.
const MAX_MESSAGE_IMAGES = 4;
const MESSAGE_IMAGE_RULES: ImageFileRules = {
  types: ["image/jpeg", "image/png", "image/webp"],
  extensions: [".jpg", ".jpeg", ".png", ".webp"],
  maxBytes: MESSAGE_IMAGE_MAX_BYTES,
  unsupportedMessage: "Images must be JPG, PNG or WebP files",
};
// For <input type="file" accept>.
const MESSAGE_IMAGE_ACCEPT = toAcceptAttribute(MESSAGE_IMAGE_RULES);

// A user-facing reason the file can't be sent, or null when it's fine.
function validateMessageImage(file: File): string | null {
  return validateImageFile(file, MESSAGE_IMAGE_RULES);
}

export {
  MAX_MESSAGE_IMAGES,
  MESSAGE_IMAGE_ACCEPT,
  MESSAGE_IMAGE_MAX_BYTES,
  validateMessageImage,
};
