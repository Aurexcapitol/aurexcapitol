import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "src/components/stageshow/kit/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Third-party agent skills (e.g. stageshow) are reference material, not app code.
    ".agents/**",
    ".claude/**",
    "src/lib/supabase/database.types.ts",
  ]),
]);

export default eslintConfig;
