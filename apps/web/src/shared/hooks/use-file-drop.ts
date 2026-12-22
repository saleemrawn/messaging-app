import { useState, type DragEvent } from "react";

interface FileDropOptions {
  onFiles: (files: File[]) => void;
  isDisabled?: boolean;
}

// Dragging selected text or a link also fires drag events; leave those alone.
function hasFiles(event: DragEvent): boolean {
  return event.dataTransfer.types.includes("Files");
}

// Makes an element accept dropped files: spread `dropHandlers` onto it, and use
// `isDragging` to highlight it while files are held over it.
function useFileDrop({ onFiles, isDisabled = false }: FileDropOptions) {
  const [isDragging, setIsDragging] = useState(false);

  function handleDragOver(event: DragEvent<HTMLElement>) {
    if (!hasFiles(event)) return;
    // Without preventDefault the browser opens the dropped file instead.
    event.preventDefault();
    if (isDisabled) return;
    event.dataTransfer.dropEffect = "copy";
    setIsDragging(true);
  }

  function handleDragLeave(event: DragEvent<HTMLElement>) {
    // Moving between children fires dragleave on the zone; ignore those.
    const next = event.relatedTarget;
    if (next instanceof Node && event.currentTarget.contains(next)) return;
    setIsDragging(false);
  }

  function handleDrop(event: DragEvent<HTMLElement>) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    setIsDragging(false);
    const files = Array.from(event.dataTransfer.files);
    if (files.length > 0 && !isDisabled) onFiles(files);
  }

  return {
    isDragging,
    dropHandlers: {
      onDragEnter: handleDragOver,
      onDragOver: handleDragOver,
      onDragLeave: handleDragLeave,
      onDrop: handleDrop,
    },
  };
}

export { useFileDrop };
