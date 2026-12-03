import { defineConfig } from "vitest/config";
export default defineConfig({test:{maxWorkers:2,hookTimeout:60000,testTimeout:15000,include:["tests/**/*.test.ts"],experimental:{fsModuleCache:true,fsModuleCachePath:"./node_modules/.vitest-module-cache"}}});
