import { describe, expect, test } from "vitest";
import {
  MESSAGE_IMAGE_MAX_BYTES,
  validateMessageImage,
} from "./validate-message-image.ts";

function makeFile(name: string, type: string, size = 1024): File {
  return new File([new Uint8Array(size)], name, { type });
}

describe("validateMessageImage", () => {
  test.each([
    ["photo.jpg", "image/jpeg"],
    ["photo.png", "image/png"],
    ["photo.webp", "image/webp"],
    ["photo.WEBP", ""],
  ])("accepts %s (%s)", (name, type) => {
    expect(validateMessageImage(makeFile(name, type))).toBeNull();
  });

  test.each([
    ["animation.gif", "image/gif"],
    ["notes.txt", "text/plain"],
    ["photo.heic", ""],
  ])("rejects %s (%s)", (name, type) => {
    expect(validateMessageImage(makeFile(name, type))).toBe(
      "Images must be JPG, PNG or WebP files",
    );
  });

  test("allows exactly 10 MB and no more", () => {
    const sized = (size: number) => makeFile("photo.png", "image/png", size);

    expect(validateMessageImage(sized(MESSAGE_IMAGE_MAX_BYTES))).toBeNull();
    expect(validateMessageImage(sized(MESSAGE_IMAGE_MAX_BYTES + 1))).toBe(
      "Image must be 10 MB or smaller",
    );
  });
});
