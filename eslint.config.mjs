import js from "@eslint/js";
import ts from "typescript-eslint";
import next from "eslint-config-next/core-web-vitals";
export default [
  { ignores: ["**/node_modules/**","**/dist/**","**/.next/**","**/next-env.d.ts","**/coverage/**","**/playwright-report/**","**/test-results/**","references/**",".local/**","backend/storage/**"] },
  js.configs.recommended,
  { files: ["**/*.mjs"], languageOptions: {globals: { URL:"readonly", fetch:"readonly", AbortSignal:"readonly", process:"readonly", console:"readonly" }} },
  ...ts.configs.recommended,
  ...next.map(config => ({...config, files:["frontend/**/*.{js,mjs,ts,tsx}"]})),
  { settings: { next: { rootDir: "frontend/" } } }
];

