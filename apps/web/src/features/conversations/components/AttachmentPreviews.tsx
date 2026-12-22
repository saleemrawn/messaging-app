import { X } from "lucide-react";
import type { ImageAttachment } from "../use-image-attachments.ts";

interface AttachmentPreviewsProps {
  attachments: ImageAttachment[];
  isDisabled: boolean;
  onRemove: (attachment: ImageAttachment) => void;
}

// Thumbnails of the images about to be sent, each with a remove button.
function AttachmentPreviews({
  attachments,
  isDisabled,
  onRemove,
}: AttachmentPreviewsProps) {
  if (attachments.length === 0) return null;

  return (
    <ul aria-label="Attached images" className="flex flex-wrap gap-3 px-1 pt-1">
      {attachments.map((attachment) => (
        <li key={attachment.previewUrl} className="relative size-16">
          <img
            src={attachment.previewUrl}
            alt={attachment.file.name}
            className="size-full rounded-lg border border-line-subtle bg-panel object-cover"
          />
          <button
            type="button"
            aria-label={`Remove ${attachment.file.name}`}
            disabled={isDisabled}
            onClick={() => {
              onRemove(attachment);
            }}
            className="absolute -top-2 -right-2 flex size-6 items-center justify-center rounded-full bg-ink text-white hover:bg-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-50"
          >
            <X aria-hidden="true" className="size-3.5" />
          </button>
        </li>
      ))}
    </ul>
  );
}

export default AttachmentPreviews;
