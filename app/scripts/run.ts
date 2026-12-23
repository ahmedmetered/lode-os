import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

export const APP = path.resolve(import.meta.dirname, "..");

/** Runs a fixed command in the app's folder and stops the script if it fails. */
export function run(command: string) {
  const { status } = spawnSync(command, { cwd: APP, stdio: "inherit", shell: true });
  if (status) process.exit(status);
}

/** SQL run in the database's container, all of it or nothing. */
function sql(text: string): string {
  const r = spawnSync("docker compose exec -T db psql -U postgres -qAt -1 -v ON_ERROR_STOP=1 -f -", { cwd: APP, shell: true, input: text, encoding: "utf8" });
  if (r.status) {
    console.error(r.stderr);
    process.exit(r.status ?? 1);
  }
  return r.stdout;
}

/** Applies the files in db/updates this database hasn't had yet, in order. db/schema.sql only runs when it is new. */
function updateDatabase() {
  const folder = path.join(APP, "db", "updates"), files = readdirSync(folder).filter((f) => /^\d{3}-[a-z0-9-]+\.sql$/.test(f)).sort();
  const had = new Set(sql("set client_min_messages = warning; create schema if not exists lode; create table if not exists lode.updates (name text primary key, applied_at timestamptz not null default now()); select name from lode.updates;").split(/\r?\n/));
  for (const f of files.filter((x) => !had.has(x))) {
    sql(`insert into lode.updates (name) values ('${f}');\n${readFileSync(path.join(folder, f), "utf8")}\nnotify pgrst, 'reload schema';\n`);
    console.log(`Database updated: ${f}`);
  }
}

export function startDatabase() {
  if (spawnSync("docker info", { shell: true, stdio: "ignore" }).status) {
    console.error("Docker isn't running. Lode keeps its database in Docker: start Docker Desktop, then try again.");
    process.exit(1);
  }
  run("docker compose up -d --wait");
  updateDatabase();
}
