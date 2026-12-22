import { param, query } from "express-validator";
import { MESSAGE_IMAGE_FILE_NAME_PATTERN } from "./message-image-keys.ts";

const isString = (value: unknown): boolean => typeof value === "string";

const getMessageImageValidators = [
  param("fileName")
    .matches(MESSAGE_IMAGE_FILE_NAME_PATTERN)
    .withMessage("Invalid image file name"),
  // Repeated parameters arrive as arrays, which isInt would check one by one.
  query("expires")
    .custom(isString)
    .withMessage("Expiry is required")
    .bail()
    .isInt({ min: 0 })
    .withMessage("Invalid expiry, expected number")
    .toInt(),
  query("signature").custom(isString).withMessage("Signature is required"),
];

export { getMessageImageValidators };
