import sharp from "sharp";
import { describe, expect, test } from "vitest";
import { processMessageImage } from "../src/message-image/message-image-processing.ts";

const makeImage = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: "#3366ff" } });

describe("processMessageImage", () => {
  test.each(["png", "jpeg", "webp"] as const)(
    "re-encodes a %s as WebP at its own size",
    async (format) => {
      const input = await makeImage(300, 200).toFormat(format).toBuffer();

      const image = await processMessageImage(input);

      expect(image).toMatchObject({ width: 300, height: 200 });
      expect(await sharp(image.data).metadata()).toMatchObject({
        format: "webp",
        width: 300,
        height: 200,
      });
    },
  );

  test("shrinks a large image to fit 2048 px, keeping its proportions", async () => {
    const input = await makeImage(4096, 1024).png().toBuffer();

    const image = await processMessageImage(input);

    expect(image).toMatchObject({ width: 2048, height: 512 });
  });

  test("applies the EXIF rotation and strips the metadata", async () => {
    const input = await makeImage(300, 200)
      .jpeg()
      .withExif({
        IFD0: { Copyright: "Secret" },
        IFD3: { GPSLatitudeRef: "N", GPSLatitude: "51/1 30/1 0/1" },
      })
      .withMetadata({ orientation: 6 })
      .toBuffer();
    expect((await sharp(input).metadata()).orientation).toBe(6);

    const image = await processMessageImage(input);

    expect(image).toMatchObject({ width: 200, height: 300 });
    const metadata = await sharp(image.data).metadata();
    expect(metadata.exif).toBeUndefined();
    expect(metadata.orientation).toBeUndefined();
  });

  test("keeps transparency", async () => {
    const input = await sharp({
      create: {
        width: 10,
        height: 10,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .png()
      .toBuffer();

    const { data } = await processMessageImage(input);

    expect((await sharp(data).metadata()).hasAlpha).toBe(true);
  });

  test("rejects a GIF", async () => {
    const input = await makeImage(10, 10).gif().toBuffer();

    await expect(processMessageImage(input)).rejects.toMatchObject({
      statusCode: 400,
      message: "Images must be JPG, PNG or WebP files",
    });
  });

  test("rejects a file that isn't an image", async () => {
    await expect(
      processMessageImage(Buffer.from("not an image")),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  test("rejects a truncated image", async () => {
    const input = await sharp({
      create: {
        width: 400,
        height: 400,
        channels: 3,
        background: "#fff",
        noise: { type: "gaussian", mean: 128, sigma: 30 },
      },
    })
      .png()
      .toBuffer();

    await expect(
      processMessageImage(input.subarray(0, input.length / 2)),
    ).rejects.toMatchObject({ statusCode: 400 });
  });
});
