import sharp, { type Metadata } from "sharp";
import { HttpError } from "../lib/http-error.ts";
import { MESSAGE_IMAGE_MAX_SIDE_PX } from "./message-image-config.ts";

// Refuses images that decode to more pixels than this (a small file can
// expand to a huge bitmap).
const MAX_INPUT_PIXELS = 8000 * 8000;
const WEBP_QUALITY = 82;
const MESSAGE_IMAGE_CONTENT_TYPE = "image/webp";
const SUPPORTED_FORMATS = new Set<string>(["jpeg", "png", "webp"]);

const UNSUPPORTED_IMAGE_MESSAGE = "Images must be JPG, PNG or WebP files";
const UNREADABLE_IMAGE_MESSAGE = "One of the images couldn't be read";
const TOO_MANY_PIXELS_MESSAGE = "One of the images has too many pixels";

interface ProcessedMessageImage {
  data: Buffer;
  contentType: string;
  width: number;
  height: number;
}

async function readMetadata(buffer: Buffer): Promise<Metadata> {
  try {
    // The pixel limit is checked by the caller, for a clearer message.
    return await sharp(buffer, { limitInputPixels: false }).metadata();
  } catch (_err: unknown) {
    throw new HttpError(400, UNSUPPORTED_IMAGE_MESSAGE);
  }
}

// Checks the upload really is a JPEG, PNG or WebP (by its content, not its
// declared type), then re-encodes it as WebP, shrunk to fit. Re-encoding drops
// EXIF data such as GPS location and anything smuggled alongside the image.
// An animated WebP keeps its first frame only.
async function processMessageImage(
  buffer: Buffer,
): Promise<ProcessedMessageImage> {
  const { format, width, height } = await readMetadata(buffer);
  if (!SUPPORTED_FORMATS.has(format)) {
    throw new HttpError(400, UNSUPPORTED_IMAGE_MESSAGE);
  }
  if (width * height > MAX_INPUT_PIXELS) {
    throw new HttpError(400, TOO_MANY_PIXELS_MESSAGE);
  }

  try {
    const { data, info } = await sharp(buffer, {
      limitInputPixels: MAX_INPUT_PIXELS,
    })
      .rotate()
      .resize(MESSAGE_IMAGE_MAX_SIDE_PX, MESSAGE_IMAGE_MAX_SIDE_PX, {
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: WEBP_QUALITY })
      .toBuffer({ resolveWithObject: true });
    return {
      data,
      contentType: MESSAGE_IMAGE_CONTENT_TYPE,
      width: info.width,
      height: info.height,
    };
  } catch (err: unknown) {
    // A valid header over damaged pixel data. Logged in case it's our fault.
    console.warn("Failed to process a message image", err);
    throw new HttpError(400, UNREADABLE_IMAGE_MESSAGE);
  }
}

export { processMessageImage, UNSUPPORTED_IMAGE_MESSAGE };
export type { ProcessedMessageImage };
