// npm run setup: writes .env with two random secrets, starts the database and builds the app.
// Safe to run again: an existing .env and everything in the database stay.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { startDatabase, run } from "./run.ts";

const env = path.resolve(import.meta.dirname, "..", ".env"), example = `${env}.example`;
if (!existsSync(env)) {
  const secret = () => randomBytes(32).toString("hex");
  writeFileSync(env, readFileSync(example, "utf8")
    .replace(/^# `npm run setup`.*\n/, "# Lode's settings. Keep this file: the database was made with these two values.\n")
    .replace(/^LODE_DB_PASSWORD=$/m, `LODE_DB_PASSWORD=${secret()}`).replace(/^LODE_DB_SECRET=$/m, `LODE_DB_SECRET=${secret()}`), { mode: 0o600 });
  console.log("Wrote .env.");
}
startDatabase();
run("npm run build");
console.log("\nReady. Start Lode with: npm start");
