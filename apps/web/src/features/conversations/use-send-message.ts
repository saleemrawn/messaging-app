import { useEffect, useRef, useState } from "react";
import { useRevalidator } from "react-router";
import {
  isUnauthorizedError,
  parseApiError,
} from "../../shared/api/api-errors.ts";
import { showErrorToast } from "../../shared/utils/toast.ts";
import { sendMessage } from "./conversation-service.ts";
import type { NewMessage } from "./types.ts";

const EMPTY_MESSAGE_ERROR = "Message can't be empty";
const SEND_FAILED_ERROR = "Couldn't send your message. Please try again.";

interface MessageSender {
  // True until the page shows the sent message.
  isSending: boolean;
  // Upload percentage while images are being sent, otherwise null.
  progress: number | null;
  error: string | undefined;
  // `onSent` runs as soon as the API has the message, before the page reloads.
  send: (message: NewMessage, onSent: () => void) => Promise<void>;
}

function toErrorMessage(error: unknown): string {
  const { message, fieldErrors } = parseApiError(error);
  return fieldErrors.content ?? message ?? SEND_FAILED_ERROR;
}

// Sends the composer's message, then reloads the page's data, which refreshes
// both the conversation and the list. A hook rather than a route action,
// because an action can't report upload progress.
function useSendMessage(conversationId: number): MessageSender {
  const { revalidate } = useRevalidator();
  const [isSending, setIsSending] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string>();
  const isMountedRef = useRef(false);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  function reportFailure(message: string) {
    // The user may have opened another conversation during a long upload.
    if (isMountedRef.current) setError(message);
    else showErrorToast(message);
  }

  async function send(message: NewMessage, onSent: () => void) {
    setError(undefined);
    if (!message.content && message.images.length === 0) {
      setError(EMPTY_MESSAGE_ERROR);
      return;
    }

    setIsSending(true);
    setProgress(message.images.length > 0 ? 0 : null);
    try {
      await sendMessage(conversationId, message, setProgress);
      onSent();
      setProgress(null);
      await revalidate();
    } catch (error: unknown) {
      // Reloading sends an expired session to the login page.
      if (isUnauthorizedError(error)) await revalidate();
      else reportFailure(toErrorMessage(error));
    } finally {
      setIsSending(false);
      setProgress(null);
    }
  }

  return { isSending, progress, error, send };
}

export { useSendMessage };
export type { MessageSender };
