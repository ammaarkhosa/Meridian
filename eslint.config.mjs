import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrorsIgnorePattern: "^_" },
      ],
      "@typescript-eslint/consistent-type-imports": [
        "warn",
        { prefer: "type-imports", fixStyle: "inline-type-imports" },
      ],
    },
  },
  // Must stay last: disables stylistic rules that conflict with Prettier.
  prettier,
  globalIgnores([
    ".next/**",
    ".qa-local/**",
    "out/**",
    "build/**",
    "drizzle/**",
    ".agent/**",
    ".agents/**",
    ".claude/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
