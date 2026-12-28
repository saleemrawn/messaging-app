import { useId, useRef, type KeyboardEvent, type SubmitEvent } from "react";
import { SendHorizontal } from "lucide-react";
import type {
  ImageAttachment,
  ImageAttachments,
} from "../use-image-attachments.ts";
import type { MessageSender } from "../use-send-message.ts";
import FormError from "../../../shared/components/FormError.tsx";
import UploadProgress from "../../../shared/components/UploadProgress.tsx";
import AttachImagesButton from "./AttachImagesButton.tsx";
import AttachmentPreviews from "./AttachmentPreviews.tsx";

// Matches the API's content validator.
const MAX_MESSAGE_LENGTH = 5000;

interface MessageComposerProps {
  attachments: ImageAttachments;
  sender: MessageSender;
  // Hides the image button and says that messages are shared.
  isDemo?: boolean;
  // Focus the message box on mount, e.g. for a conversation just started.
  shouldAutoFocus?: boolean;
}

// Writes and sends a message: text, images, or both. Mount it with a key per
// conversation so a draft and its error don't carry over to another one.
function MessageComposer({
  attachments,
  sender,
  isDemo = false,
  shouldAutoFocus = false,
}: MessageComposerProps) {
  const { isSending, progress, error: sendError, send } = sender;
  const formRef = useRef<HTMLFormElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const errorId = useId();
  const hintId = useId();
  const error = attachments.error ?? sendError;

  // Runs before the page has reloaded. It only clears the box if the user
  // hasn't kept typing since, then hands focus back for the next message.
  function handleSent(submittedText: string) {
    attachments.clear();
    const textarea = textareaRef.current;
    if (!textarea) return;
    if (textarea.value === submittedText) textarea.value = "";
    textarea.focus();
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    // aria-disabled rather than disabled keeps focus on the button while sending.
    if (isSending) return;
    const text = textareaRef.current?.value ?? "";
    const images = attachments.items.map(({ file }) => file);
    void send({ content: text.trim(), images }, () => {
      handleSent(text);
    });
  }

  function handleRemove(attachment: ImageAttachment) {
    attachments.remove(attachment);
    // The button that had focus is gone.
    textareaRef.current?.focus();
  }

  // Enter sends and Shift + Enter falls through to the default new line. Skip
  // Enter while an IME is composing, where it confirms a character instead.
  // requestSubmit() goes through handleSubmit, so its sending guard still applies.
  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key !== "Enter" ||
      event.shiftKey ||
      event.nativeEvent.isComposing
    ) {
      return;
    }
    event.preventDefault();
    formRef.current?.requestSubmit();
  }

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      className="flex flex-col gap-2 px-4 pt-2 pb-4 sm:px-8 sm:pb-6"
    >
      <FormError id={errorId} message={error} />
      {progress !== null && <UploadProgress percent={progress} />}
      <div className="flex flex-col gap-2 rounded-xl border border-line-strong bg-white p-3 focus-within:border-brand">
        <AttachmentPreviews
          attachments={attachments.items}
          isDisabled={isSending}
          onRemove={handleRemove}
        />
        <div className="flex items-end gap-2">
          {!isDemo && (
            <AttachImagesButton
              isDisabled={isSending}
              onFiles={attachments.add}
            />
          )}
          <textarea
            ref={textareaRef}
            name="content"
            aria-label="Message"
            autoFocus={shouldAutoFocus}
            aria-invalid={sendError ? true : undefined}
            aria-describedby={error ? `${errorId} ${hintId}` : hintId}
            onKeyDown={handleKeyDown}
            placeholder="Write a message…"
            rows={2}
            maxLength={MAX_MESSAGE_LENGTH}
            className="min-w-0 flex-1 resize-none px-1 py-1 text-sm leading-[1.55] text-ink outline-none placeholder:text-muted"
          />
          <button
            type="submit"
            aria-label="Send"
            aria-disabled={isSending}
            className="flex size-11 shrink-0 items-center justify-center rounded-[9px] bg-brand text-white hover:bg-brand-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand aria-disabled:opacity-50"
          >
            <SendHorizontal aria-hidden="true" className="size-5.5" strokeWidth={1.75} />
          </button>
        </div>
      </div>
      <p id={hintId} className="px-1 text-xs text-muted">
        {isDemo
          ? "This demo is shared, so other visitors can read what you send."
          : "Enter to send · Shift + Enter for a new line"}
      </p>
    </form>
  );
}

export default MessageComposer;
