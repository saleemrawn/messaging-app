import type { NextFunction, Response } from "express";
import type { ApiResponse } from "../types/api-types.ts";

interface StoredFileOptions {
  directory: string;
  // Must already be validated against the feature's file name pattern.
  fileName: string;
  cacheControl: string;
  notFoundMessage: string;
}

function isNotFoundError(err: Error): boolean {
  return "statusCode" in err && err.statusCode === 404;
}

// Sends a file from local storage, answering 404 in the usual envelope.
function sendStoredFile(
  res: Response<ApiResponse<never>>,
  next: NextFunction,
  { directory, fileName, cacheControl, notFoundMessage }: StoredFileOptions,
): void {
  res.sendFile(
    fileName,
    {
      root: directory,
      dotfiles: "deny",
      cacheControl: false,
      headers: {
        "Cache-Control": cacheControl,
        "X-Content-Type-Options": "nosniff",
      },
    },
    (err?: Error) => {
      if (!err || res.headersSent) return;
      if (isNotFoundError(err)) {
        res.status(404).json({ success: false, message: notFoundMessage });
        return;
      }
      next(err);
    },
  );
}

export { sendStoredFile };
