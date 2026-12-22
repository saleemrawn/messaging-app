import { useState } from "react";
import { ImageOff } from "lucide-react";
import { toApiUrl } from "../../../shared/api/api-url.ts";
import type { MessageImage } from "../types.ts";

interface MessagePhotoProps {
  image: MessageImage;
  alt: string;
  className: string;
  isLazy?: boolean;
}

// One image of a message, or a note in its place if it can't be loaded. Key it
// by URL, so a refreshed link gets another try.
function MessagePhoto({
  image,
  alt,
  className,
  isLazy = false,
}: MessagePhotoProps) {
  const [hasFailed, setHasFailed] = useState(false);

  if (hasFailed) {
    return (
      <span
        className={`flex flex-col items-center justify-center gap-1 bg-panel p-2 text-center text-xs text-muted ${className}`}
      >
        <ImageOff aria-hidden="true" className="size-5" strokeWidth={1.5} />
        Photo unavailable
      </span>
    );
  }

  return (
    <img
      src={toApiUrl(image.url)}
      alt={alt}
      width={image.width}
      height={image.height}
      loading={isLazy ? "lazy" : "eager"}
      onError={() => {
        setHasFailed(true);
      }}
      className={className}
    />
  );
}

export default MessagePhoto;
