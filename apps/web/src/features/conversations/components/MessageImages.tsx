import { useState, type CSSProperties } from "react";
import type { MessageImage } from "../types.ts";
import { getPhotoLabel } from "../utils/photo-label.ts";
import ImageViewerDialog from "./ImageViewerDialog.tsx";
import MessagePhoto from "./MessagePhoto.tsx";

const MAX_WIDTH_PX = 320;
const MAX_HEIGHT_PX = 360;
// Keeps a very long or thin image big enough to see and tap.
const MIN_SIDE_PX = 64;

interface MessageImagesProps {
  images: MessageImage[];
  // Who sent them, for alt text: a first name or "you".
  from: string;
}

// A lone image keeps its proportions. The size is known before it loads, so
// the conversation doesn't jump when it does.
function singleImageStyle({ width, height }: MessageImage): CSSProperties {
  const fittedWidth = Math.min(
    MAX_WIDTH_PX,
    width,
    (MAX_HEIGHT_PX * width) / height,
  );
  return {
    width: Math.max(MIN_SIDE_PX, fittedWidth),
    minHeight: MIN_SIDE_PX,
    maxHeight: MAX_HEIGHT_PX,
    aspectRatio: `${String(width)} / ${String(height)}`,
  };
}

// Several images share a two-column grid of squares; the first of three spans
// the full width.
function gridImageClass(index: number, count: number): string {
  return count === 3 && index === 0 ? "col-span-2 aspect-[2/1]" : "aspect-square";
}

// A message's images. Clicking one opens it in the viewer.
function MessageImages({ images, from }: MessageImagesProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const isSingle = images.length === 1;

  return (
    <>
      <div
        className={
          isSingle ? "max-w-full" : "grid w-80 max-w-full grid-cols-2 gap-1"
        }
      >
        {images.map((image, index) => (
          <button
            key={image.id}
            type="button"
            aria-haspopup="dialog"
            onClick={() => {
              setOpenIndex(index);
            }}
            style={isSingle ? singleImageStyle(image) : undefined}
            className={`block max-w-full cursor-zoom-in overflow-hidden rounded-[14px] bg-bubble focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${isSingle ? "" : gridImageClass(index, images.length)}`}
          >
            <MessagePhoto
              key={image.url}
              image={image}
              alt={getPhotoLabel(index, images.length, from)}
              isLazy
              className="size-full object-cover"
            />
          </button>
        ))}
      </div>
      {openIndex !== null && (
        <ImageViewerDialog
          images={images}
          initialIndex={openIndex}
          from={from}
          onClose={() => {
            setOpenIndex(null);
          }}
        />
      )}
    </>
  );
}

export default MessageImages;
