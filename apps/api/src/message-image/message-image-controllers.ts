import path from "node:path";
import type { NextFunction, Request, Response } from "express";
import { matchedData } from "express-validator";
import type { ApiResponse } from "../types/api-types.ts";
import type {
  GetMessageImageReqParams,
  GetMessageImageValidatedReq,
} from "../types/message-image-types.ts";
import { sendStoredFile } from "../storage/send-stored-file.ts";
import {
  MESSAGE_IMAGE_KEY_PREFIX,
  messageImageKeyFor,
} from "./message-image-keys.ts";
import { isValidImageSignature } from "./message-image-signing.ts";
import { getMessageImageStorageDir } from "./message-image-storage.ts";

const MS_PER_SECOND = 1000;

// Private keeps shared caches out, and nothing outlives the URL itself.
function toCacheControl(expires: number): string {
  const secondsLeft = Math.floor(expires - Date.now() / MS_PER_SECOND);
  return `private, max-age=${String(Math.max(0, secondsLeft))}, immutable`;
}

// Serves images from the local storage folder. Only mounted with the local
// driver; an S3 bucket serves its own files.
const getMessageImage = (
  req: Request<GetMessageImageReqParams>,
  res: Response<ApiResponse<never>>,
  next: NextFunction,
) => {
  const { fileName, expires, signature }: GetMessageImageValidatedReq =
    matchedData(req);
  const key = messageImageKeyFor(fileName);

  if (!isValidImageSignature({ key, expires, signature })) {
    res.status(403).json({
      success: false,
      message: "This image link is invalid or has expired",
    });
    return;
  }

  sendStoredFile(res, next, {
    directory: path.join(getMessageImageStorageDir(), MESSAGE_IMAGE_KEY_PREFIX),
    fileName,
    cacheControl: toCacheControl(expires),
    notFoundMessage: "Image not found",
  });
};

export { getMessageImage };
