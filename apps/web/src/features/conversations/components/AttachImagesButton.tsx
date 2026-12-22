import { useId, type ChangeEvent } from "react";
import { ImagePlus } from "lucide-react";
import { MESSAGE_IMAGE_ACCEPT } from "../utils/validate-message-image.ts";

interface AttachImagesButtonProps {
  isDisabled: boolean;
  onFiles: (files: File[]) => void;
}

// The file input is visually hidden but stays keyboard-focusable; its label is
// the button people see.
function AttachImagesButton({ isDisabled, onFiles }: AttachImagesButtonProps) {
  const inputId = useId();

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    // Cleared so picking the same file again still fires a change.
    event.target.value = "";
    if (files.length > 0) onFiles(files);
  }

  return (
    <div className="relative shrink-0">
      <input
        id={inputId}
        type="file"
        multiple
        accept={MESSAGE_IMAGE_ACCEPT}
        aria-label="Attach images"
        disabled={isDisabled}
        onChange={handleChange}
        className="peer sr-only"
      />
      <label
        htmlFor={inputId}
        title="Attach images"
        className="flex size-11 cursor-pointer items-center justify-center rounded-[9px] text-muted peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand peer-disabled:cursor-not-allowed peer-disabled:opacity-50 hover:bg-tint hover:text-brand"
      >
        <ImagePlus aria-hidden="true" className="size-5.5" strokeWidth={1.75} />
      </label>
    </div>
  );
}

export default AttachImagesButton;
