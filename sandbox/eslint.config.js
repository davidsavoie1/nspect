import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import prettier from "eslint-config-prettier";
import svelte from "eslint-plugin-svelte";
import globals from "globals";

export default defineConfig([
  globalIgnores(["dist/**"]),
  js.configs.recommended,
  ...svelte.configs["flat/recommended"],
  ...svelte.configs["flat/prettier"],
  {
    name: "sandbox:rules",
    rules: {
      "no-console": "warn",
      "no-unused-labels": "off",
      "no-unused-vars": ["error", { ignoreRestSiblings: true }],
    },
  },
  {
    name: "sandbox:browser",
    files: ["main.js", "src/**/*.{js,svelte}"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: globals.browser,
    },
  },
  {
    name: "sandbox:node",
    files: ["*.config.{js,cjs}", "eslint.config.js"],
    languageOptions: {
      ecmaVersion: "latest",
      globals: globals.node,
    },
  },
  prettier,
]);
