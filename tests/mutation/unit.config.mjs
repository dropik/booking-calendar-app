import { stryker } from "./base.mjs";

export default stryker("unit", ["src/utils.ts", "src/redux/**/*.ts", "!src/redux/{hooks,store}.ts"]);
