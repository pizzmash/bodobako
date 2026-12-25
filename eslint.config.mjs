import parser from "@typescript-eslint/parser";
import typescript from "@typescript-eslint/eslint-plugin";
import hooks from "eslint-plugin-react-hooks";

export default [
  { ignores: [".studio/**", "**/dist/**", "**/.wrangler/**", "test-results/**", "playwright-report/**"] },
  {
    files: ["packages/*/src/**/*.{ts,tsx}", "e2e/**/*.ts", "scripts/**/*.ts"],
    languageOptions: { parser },
    plugins: { "@typescript-eslint": typescript, "react-hooks": hooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "@typescript-eslint/no-unused-vars": ["error", { args: "none", caughtErrors: "none", varsIgnorePattern: "^_", ignoreRestSiblings: true }],
    },
  },
];
