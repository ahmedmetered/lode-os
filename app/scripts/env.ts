// Loads .env into plain Node scripts (Next does this for the app).
import { existsSync } from "node:fs";
import path from "node:path";
const file = path.resolve(import.meta.dirname, "..", ".env");
if (existsSync(file)) process.loadEnvFile(file);
