import eslintPluginPrettierRecommended from "eslint-plugin-prettier/recommended";

import globals from "globals";
import pluginJs from "@eslint/js";
import pluginReactConfig from "eslint-plugin-react/configs/recommended.js";
import { fixupConfigRules } from "@eslint/compat";
import tseslint from "typescript-eslint";

const tsFiles = ["**/*.{ts,tsx}"];

export default [
  { ignores: ["dist/"] },
  { files: ["**/*.{js,mjs,cjs,jsx}"] },
  { languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } } },
  { languageOptions: { globals: globals.browser } },
  pluginJs.configs.recommended,
  { settings: { react: { version: "detect" } } }, // Needed by pluginReactConfig
  ...fixupConfigRules(pluginReactConfig),
  eslintPluginPrettierRecommended,
  {
    rules: {
      "react/prop-types": 0,
    },
  },
  ...tseslint.configs.recommended.map((config) => ({
    ...config,
    files: tsFiles,
  })),
  {
    files: tsFiles,
    rules: {
      "react/react-in-jsx-scope": 0, // tsconfig uses the react-jsx transform
      "@typescript-eslint/consistent-type-assertions": [
        "error",
        { assertionStyle: "never" },
      ],
      "@typescript-eslint/no-non-null-assertion": "error",
      "@typescript-eslint/no-explicit-any": "error",
      // consistent-type-assertions still allows `as const`.
      "no-restricted-syntax": ["error", "TSAsExpression"],
    },
  },
];
