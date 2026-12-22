const BYTES_PER_MB = 1024 * 1024;
const EMPTY_FILE_MESSAGE = "That file is empty";

interface ImageFileRules {
  types: string[];
  // Lowercase, with the dot.
  extensions: string[];
  maxBytes: number;
  unsupportedMessage: string;
}

// Some systems leave a file's MIME type blank; fall back to its extension.
function isAcceptedType(
  { name, type }: File,
  { types, extensions }: ImageFileRules,
): boolean {
  if (type) return types.includes(type);
  const lowerName = name.toLowerCase();
  return extensions.some((extension) => lowerName.endsWith(extension));
}

// A user-facing reason the file can't be used, or null when it's fine.
function validateImageFile(file: File, rules: ImageFileRules): string | null {
  if (!isAcceptedType(file, rules)) return rules.unsupportedMessage;
  if (file.size === 0) return EMPTY_FILE_MESSAGE;
  if (file.size > rules.maxBytes) {
    return `Image must be ${String(rules.maxBytes / BYTES_PER_MB)} MB or smaller`;
  }
  return null;
}

// The value for <input type="file" accept>.
function toAcceptAttribute({ types, extensions }: ImageFileRules): string {
  return [...types, ...extensions].join(",");
}

export { BYTES_PER_MB, toAcceptAttribute, validateImageFile };
export type { ImageFileRules };
