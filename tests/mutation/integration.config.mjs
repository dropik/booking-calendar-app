import { stryker } from "./base.mjs";

export default stryker("integration", [
  "src/**/*.{ts,tsx}", "!src/index.tsx", "!src/utils.ts", "!src/redux/*Slice.ts", "!src/components/m3/theme.ts",
]);
