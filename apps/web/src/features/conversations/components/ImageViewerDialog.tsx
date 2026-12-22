import {
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import type { MessageImage } from "../types.ts";
import { getPhotoLabel } from "../utils/photo-label.ts";
import MessagePhoto from "./MessagePhoto.tsx";

interface ImageViewerDialogProps {
  images: MessageImage[];
  initialIndex: number;
  from: string;
  // Runs after the dialog closes, however it was closed.
  onClose: () => void;
}

const BUTTON_CLASS =
  "flex size-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white aria-disabled:opacity-30";

// Shows a message's images full screen, one at a time. Render it only while
// open. Previous and next stop at the ends.
function ImageViewerDialog({
  images,
  initialIndex,
  from,
  onClose,
}: ImageViewerDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(initialIndex);
  const image = images[index];
  const isFirst = index === 0;
  const isLast = index === images.length - 1;
  const label = getPhotoLabel(index, images.length, from);

  // showModal() gives focus containment, an inert page behind and Escape.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  function close() {
    dialogRef.current?.close();
  }

  function step(offset: number) {
    setIndex(Math.min(Math.max(index + offset, 0), images.length - 1));
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key === "ArrowLeft") step(-1);
    if (event.key === "ArrowRight") step(1);
  }

  function handleClick(event: MouseEvent<HTMLDialogElement>) {
    // The dark area around the image closes it, like the backdrop elsewhere.
    if (event.target instanceof Element && event.target.closest("img, button")) {
      return;
    }
    close();
  }

  return (
    <dialog
      ref={dialogRef}
      aria-label={label}
      onClose={onClose}
      onKeyDown={handleKeyDown}
      onClick={handleClick}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-black/90 p-0 text-white backdrop:bg-black/40"
    >
      <div className="flex h-full flex-col gap-3 p-4">
        <div className="flex items-center justify-between">
          <p aria-live="polite" className="text-sm">
            {images.length > 1 &&
              `${String(index + 1)} of ${String(images.length)}`}
          </p>
          <button
            type="button"
            aria-label="Close"
            onClick={close}
            className={BUTTON_CLASS}
          >
            <X aria-hidden="true" className="size-5.5" />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <MessagePhoto
            key={image.url}
            image={image}
            alt={label}
            className="max-h-full max-w-full rounded object-contain"
          />
        </div>
        {images.length > 1 && (
          <div className="flex justify-center gap-4">
            {/* aria-disabled keeps focus on the button at either end. */}
            <button
              type="button"
              aria-label="Previous photo"
              aria-disabled={isFirst}
              onClick={() => {
                step(-1);
              }}
              className={BUTTON_CLASS}
            >
              <ChevronLeft aria-hidden="true" className="size-5.5" />
            </button>
            <button
              type="button"
              aria-label="Next photo"
              aria-disabled={isLast}
              onClick={() => {
                step(1);
              }}
              className={BUTTON_CLASS}
            >
              <ChevronRight aria-hidden="true" className="size-5.5" />
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}

export default ImageViewerDialog;
