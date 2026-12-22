import { useEffect, useRef, useState } from "react";
import {
  MAX_MESSAGE_IMAGES,
  validateMessageImage,
} from "./utils/validate-message-image.ts";

const TOO_MANY_IMAGES_ERROR = `You can send up to ${String(MAX_MESSAGE_IMAGES)} images at once`;

// An image chosen for the next message. The preview is an object URL, unique
// per attachment, so it doubles as its key.
interface ImageAttachment {
  file: File;
  previewUrl: string;
}

interface ImageAttachments {
  items: ImageAttachment[];
  // Why the last files added weren't all accepted.
  error: string | undefined;
  add: (files: File[]) => void;
  remove: (attachment: ImageAttachment) => void;
  clear: () => void;
}

function revokePreviews(items: ImageAttachment[]) {
  for (const { previewUrl } of items) URL.revokeObjectURL(previewUrl);
}

// The images attached to the message being written. Unusable files, and any
// over the limit, are left out with an error; the rest are still added.
function useImageAttachments(): ImageAttachments {
  const [items, setItems] = useState<ImageAttachment[]>([]);
  const [error, setError] = useState<string>();
  const itemsRef = useRef(items);

  useEffect(() => {
    itemsRef.current = items;
  });

  // Frees whatever is still attached when the conversation is closed.
  useEffect(
    () => () => {
      revokePreviews(itemsRef.current);
    },
    [],
  );

  function add(files: File[]) {
    const problem = files.map(validateMessageImage).find(Boolean);
    const usable = files.filter((file) => validateMessageImage(file) === null);
    const accepted = usable.slice(0, MAX_MESSAGE_IMAGES - items.length);
    const limitError =
      accepted.length < usable.length ? TOO_MANY_IMAGES_ERROR : undefined;

    setError(problem ?? limitError);
    setItems([
      ...items,
      ...accepted.map((file) => ({
        file,
        previewUrl: URL.createObjectURL(file),
      })),
    ]);
  }

  function remove(attachment: ImageAttachment) {
    revokePreviews([attachment]);
    setItems(items.filter((item) => item !== attachment));
    setError(undefined);
  }

  function clear() {
    revokePreviews(itemsRef.current);
    setItems([]);
    setError(undefined);
  }

  return { items, error, add, remove, clear };
}

export { useImageAttachments };
export type { ImageAttachment, ImageAttachments };
