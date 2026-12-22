import { spawnSync } from "node:child_process";
import path from "node:path";

export const APP = path.resolve(import.meta.dirname, "..");

/** Runs a fixed command in the app's folder and stops the script if it fails. */
export function run(command: string) {
  const { status } = spawnSync(command, { cwd: APP, stdio: "inherit", shell: true });
  if (status) process.exit(status);
}

export function startDatabase() {
  if (spawnSync("docker info", { shell: true, stdio: "ignore" }).status) {
    console.error("Docker isn't running. Lode keeps its database in Docker: start Docker Desktop, then try again.");
    process.exit(1);
  }
  run("docker compose up -d --wait");
}
