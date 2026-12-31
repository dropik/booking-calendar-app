import js from "@eslint/js";
import stylistic from "@stylistic/eslint-plugin";
import { defineConfig } from "eslint/config";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default defineConfig(
  { ignores: ["dist", "coverage", "reports", "playwright-report", "test-results", ".stryker-tmp", "terraform"] },
  {
    files: ["**/*.{ts,tsx,mts}"],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    plugins: { "@stylistic": stylistic, "react-hooks": reactHooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
      // props of components without any: Props = {}
      "@typescript-eslint/no-empty-object-type": ["error", { allowObjectTypes: "always" }],
      "@typescript-eslint/no-unused-vars": ["error", { varsIgnorePattern: "^_" }],
      "@stylistic/linebreak-style": ["error", "unix"],
      "@stylistic/quotes": ["error", "double"],
      "@stylistic/semi": ["error", "always"],
    },
  },
  {
    // use() of Playwright is not the hook of React
    files: ["tests/golden/**"],
    rules: { "react-hooks/rules-of-hooks": "off" },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: { "@stylistic/indent": ["error", 2] },
  },
);
