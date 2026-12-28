import { useId, useState } from "react";
import { useNavigate } from "react-router";
import { parseApiError } from "../../../shared/api/api-errors.ts";
import FormError from "../../../shared/components/FormError.tsx";
import { useIsSlow } from "../../../shared/hooks/use-is-slow.ts";
import { loginToDemo } from "../auth-service.ts";

// Lets visitors look around without signing up.
function DemoLogin() {
  const navigate = useNavigate();
  const noteId = useId();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string>();
  // The server may have to wake up, and clear what earlier visitors left.
  const isSlow = useIsSlow(isSubmitting);

  async function handleClick() {
    setIsSubmitting(true);
    setError(undefined);
    try {
      await loginToDemo();
      await navigate("/", { replace: true });
    } catch (err: unknown) {
      setError(parseApiError(err).message);
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex w-full flex-col gap-2 text-center">
      <FormError message={error} />
      <button
        type="button"
        disabled={isSubmitting}
        aria-describedby={noteId}
        onClick={() => void handleClick()}
        className="rounded-lg border border-line-strong bg-canvas px-4 py-2 font-medium text-ink hover:bg-tint/60 focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-50"
      >
        {isSubmitting ? "Opening the demo…" : "Try the demo"}
      </button>
      {/* Always rendered, so screen readers announce the text when it appears.
          The margin undoes the gap while it's empty. */}
      <p role="status" className="text-sm text-ink empty:-mt-2">
        {isSlow && "Getting the demo ready. This can take about a minute."}
      </p>
      <p id={noteId} className="text-sm text-muted">
        No sign-up needed, the demo account is shared with other visitors.
      </p>
    </div>
  );
}

export default DemoLogin;
