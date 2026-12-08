import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";
import { defineConfig, globalIgnores } from "eslint/config";

// Arbitrary Tailwind font sizes below 12px (text-xs), e.g. text-[11px] or text-[0.7rem].
const SMALL_TEXT_PATTERN =
  "text-\\[(?:(?:\\d|1[01])(?:\\.\\d+)?px|0?\\.(?:[0-6]\\d*|7(?:[0-4]\\d*)?)r?em)\\]";
const SMALL_TEXT_MESSAGE =
  "Font sizes must be at least 12px. Use text-xs or larger.";

export default defineConfig([
  globalIgnores(["dist"]),
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: `Literal[value=/${SMALL_TEXT_PATTERN}/]`,
          message: SMALL_TEXT_MESSAGE,
        },
        {
          selector: `TemplateElement[value.raw=/${SMALL_TEXT_PATTERN}/]`,
          message: SMALL_TEXT_MESSAGE,
        },
      ],
    },
  },
]);
