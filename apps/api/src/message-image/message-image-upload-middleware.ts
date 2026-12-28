import multer, { MulterError } from "multer";
import type { RequestHandler } from "express";
import { forbidDemo } from "../demo/demo-middleware.ts";
import { HttpError } from "../lib/http-error.ts";
import { messageImageUploadRateLimit } from "../rate-limit/rate-limit-middleware.ts";
import {
  MAX_MESSAGE_IMAGES,
  MESSAGE_IMAGE_MAX_BYTES,
} from "./message-image-config.ts";
import { UNSUPPORTED_IMAGE_MESSAGE } from "./message-image-processing.ts";

const IMAGES_FIELD_NAME = "images";
// A quick first check; the real format is checked when the image is decoded.
// Browsers send octet-stream for a file whose type they don't know.
const ACCEPTED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/octet-stream",
]);
// Room for the longest caption in any encoding; the content validator checks
// its real length.
const MAX_CAPTION_BYTES = 64 * 1024;

const ERROR_MESSAGES: Partial<Record<MulterError["code"], string>> = {
  LIMIT_FILE_COUNT: `You can send up to ${String(MAX_MESSAGE_IMAGES)} images at once`,
  LIMIT_FIELD_VALUE: "Message is too long",
};

// Kept in memory: images are re-encoded before anything is written to disk.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MESSAGE_IMAGE_MAX_BYTES,
    files: MAX_MESSAGE_IMAGES,
    fields: 1,
    fieldSize: MAX_CAPTION_BYTES,
  },
  fileFilter: (_req, file, callback) => {
    if (ACCEPTED_MIME_TYPES.has(file.mimetype)) {
      callback(null, true);
      return;
    }
    callback(new HttpError(400, UNSUPPORTED_IMAGE_MESSAGE));
  },
}).array(IMAGES_FIELD_NAME);

function toHttpError(err: unknown): HttpError {
  if (err instanceof HttpError) return err;
  if (!(err instanceof MulterError)) {
    // Nothing is written while parsing, so this is a malformed body.
    return new HttpError(400, "The upload couldn't be read");
  }
  if (err.code === "LIMIT_FILE_SIZE") {
    return new HttpError(413, "Each image must be 10 MB or smaller");
  }
  return new HttpError(
    400,
    ERROR_MESSAGES[err.code] ??
      'Send images in the "images" field and text in "content"',
  );
}

const parseMessageImages: RequestHandler = (req, res, next) => {
  upload(req, res, (err: unknown) => {
    next(err ? toHttpError(err) : undefined);
  });
};

// Applies a handler to multipart requests only, so a plain JSON message skips
// it.
const forMultipart =
  (handler: RequestHandler): RequestHandler =>
  (req, res, next) => {
    if (!req.is("multipart/form-data")) {
      next();
      return undefined;
    }
    return handler(req, res, next);
  };

// Limits and parses image uploads. Read the files with getUploadedImages().
const messageImageUpload = [
  forMultipart(forbidDemo),
  forMultipart(messageImageUploadRateLimit),
  forMultipart(parseMessageImages),
];

function isUploadedFile(file: unknown): file is { buffer: Buffer } {
  return (
    typeof file === "object" &&
    file !== null &&
    "buffer" in file &&
    Buffer.isBuffer(file.buffer)
  );
}

// The uploaded files' contents, in the order they were sent. Takes any
// object so validators, whose request type isn't Express's, can use it too.
function getUploadedImages(req: object): Buffer[] {
  const files: unknown[] =
    "files" in req && Array.isArray(req.files) ? req.files : [];
  return files.filter(isUploadedFile).map(({ buffer }) => buffer);
}

export { messageImageUpload, getUploadedImages };
