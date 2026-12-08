import { useState } from "react";
import { useFetcher } from "react-router";
import { LogOut } from "lucide-react";
import type { LeaveGroupResult } from "../actions.ts";
import { leaveGroupPath } from "../paths.ts";
import FormError from "../../../shared/components/FormError.tsx";

interface LeaveGroupSectionProps {
  conversationId: number;
}

// Leaving asks once more inline. On success the action navigates to the list,
// which closes the dialog; a failure stays here as an inline error.
function LeaveGroupSection({ conversationId }: LeaveGroupSectionProps) {
  const fetcher = useFetcher<LeaveGroupResult>();
  const [isConfirming, setIsConfirming] = useState(false);
  const isLeaving = fetcher.state !== "idle";
  const error = isLeaving ? undefined : fetcher.data?.error;

  if (!isConfirming) {
    return (
      <button
        type="button"
        onClick={() => {
          setIsConfirming(true);
        }}
        className="flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
      >
        <LogOut aria-hidden="true" className="size-4" />
        Leave group
      </button>
    );
  }

  return (
    <fetcher.Form
      method="post"
      action={leaveGroupPath(conversationId)}
      onSubmit={(event) => {
        if (isLeaving) event.preventDefault();
      }}
      className="flex flex-col gap-3 rounded-xl bg-red-50 p-4"
    >
      <p className="text-sm text-ink">
        Leave this group? You&apos;ll stop receiving its messages.
      </p>
      <FormError message={error} />
      <div className="flex justify-end gap-2">
        <button
          type="button"
          // Moves focus here from the Leave group button this replaced.
          autoFocus
          onClick={() => {
            setIsConfirming(false);
          }}
          className="rounded-lg border border-line-strong bg-white px-3 py-2 text-sm font-medium text-ink hover:bg-tint/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          Cancel
        </button>
        <button
          type="submit"
          aria-disabled={isLeaving}
          className="rounded-lg bg-red-700 px-3 py-2 text-sm font-medium text-white hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 aria-disabled:opacity-60"
        >
          {isLeaving ? "Leaving…" : "Leave"}
        </button>
      </div>
    </fetcher.Form>
  );
}

export default LeaveGroupSection;
