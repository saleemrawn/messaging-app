import { useId } from "react";
import { useFetcher } from "react-router";
import type { GroupFormResult } from "../actions.ts";
import { renameGroupPath } from "../paths.ts";
import FormError from "../../../shared/components/FormError.tsx";

// Matches the API's group name validator.
const MAX_GROUP_NAME_LENGTH = 100;

interface RenameGroupFormProps {
  conversationId: number;
  name: string | null;
}

// Any member can rename the group; saving a blank name clears it, and the
// title falls back to the members' first names.
function RenameGroupForm({ conversationId, name }: RenameGroupFormProps) {
  const fetcher = useFetcher<GroupFormResult>();
  const inputId = useId();
  const errorId = useId();
  const isSaving = fetcher.state !== "idle";
  const result = isSaving ? undefined : fetcher.data;
  const error = result && !result.ok ? result.error : undefined;

  return (
    <fetcher.Form
      method="post"
      action={renameGroupPath(conversationId)}
      onSubmit={(event) => {
        if (isSaving) event.preventDefault();
      }}
      className="flex flex-col gap-2"
    >
      <label htmlFor={inputId} className="text-sm font-medium">
        Group name
      </label>
      <div className="flex gap-2">
        <input
          id={inputId}
          name="name"
          autoComplete="off"
          defaultValue={name ?? ""}
          maxLength={MAX_GROUP_NAME_LENGTH}
          placeholder="Add a group name"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className="min-w-0 flex-1 rounded-lg border border-line-strong px-3 py-2 focus:border-brand focus:outline-none"
        />
        <button
          type="submit"
          aria-disabled={isSaving}
          className="shrink-0 rounded-lg border border-line-strong px-3 py-2 text-sm font-medium text-ink hover:bg-tint/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand aria-disabled:opacity-50"
        >
          {isSaving ? "Saving…" : "Save"}
        </button>
      </div>
      <p role="status" className="min-h-5 text-sm text-muted">
        {result?.ok && "Group name saved"}
      </p>
      <FormError id={errorId} message={error} />
    </fetcher.Form>
  );
}

export default RenameGroupForm;
