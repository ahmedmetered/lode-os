# Instructions for AI agents

These instructions are for any coding agent working in this repo: Claude Code, Codex, Cursor, Gemini CLI or another. `CLAUDE.md` and `GEMINI.md` only point here.

This repo holds a command-line tool (`src/`) and an app for the browser (`app/`, with its own [README](app/README.md)). Everything up to "Working on the code" is about the command-line tool, which has no server to start. Run commands with `npm run lode -- <command>`; `npm run lode` alone lists them.

lode-os never calls an AI model: **you are the AI.** Its commands prepare the work and check the results; you do the thinking.

## Setting up the app for someone

They may never have used a terminal. Say what each step does in plain words, and ask before installing anything.

1. **Check what's there:** `node -v` (24 or newer), `git --version`, and `docker info`, which fails if Docker isn't running. Help with what's missing. Docker Desktop is a large install, may need a restart, and has to be opened once by them.
2. **Look for an earlier Lode:** if `docker volume ls` lists `lode-os_db`, its database already exists and only opens with the `app/.env` it was made with. Find that folder and use it. If you can't, stop and ask. **Never run `docker compose down -v` or delete that volume or `.env`:** it would delete their notes.
3. **Install and build,** in the `app` folder: `npm install`, then `npm run setup`. The setup writes `.env`, starts the database and builds the app. The first time takes several minutes. npm may warn about install scripts it skipped: Lode works without them. Don't print what's in `.env`.
4. **Have them start it in a terminal window of their own,** because Lode stops when that window closes. Give them the exact commands with the full path: `cd` into the `app` folder, then `npm start`. If you start it yourself, tell them that it stops when you do.
5. **Check that it answers** at http://localhost:3400. If port 3400 or 3401 is taken, see "Settings" in `app/README.md`; don't stop another program to free it.
6. **Connect yourself.** In Claude Code: `claude mcp add --transport http --scope user lode http://localhost:3400/api/mcp`. Then they open a new Claude Code session, type `/mcp`, choose `lode`, and press **Allow** on the page that opens. That click is theirs to make.
7. **Finish by telling them** how to start Lode again after a restart (Docker Desktop first, then the commands from step 4), and to add their first course.

Lode has no sign-in. Don't put it on the internet or on their network as part of the setup.

## Writing notes for a waiting lecture

`npm run lode -- add …` transcribes a lecture and leaves it waiting for its notes, which you write.

When asked to write the notes for a waiting lecture:

1. **Find the lecture.** Look for a `status.json` under `courses/*/work/*/` whose state is `waiting_for_notes` (or `needs_review`). If there is more than one, ask which.
2. **Read the request.** In the lecture's `request/` folder:
   - `system.md` holds the rules. Follow them exactly.
   - `user.md` holds the course, the log of earlier lectures and the transcript.
   - Every PDF in `slides/` is a slide deck. If you can't read PDFs, say so: the notes depend on the slides.
3. **Write the notes.** Write the complete lecture file as the rules describe it: the exact header on line 1, the six sections, then the completion line. Write nothing before or after it. Save it as `request/notes.md`.
4. **Hand them back.** Run `npm run lode -- deliver --course courses/<CODE> --lecture W<N>L<L> --file <that path>`. If it reports errors, fix the file and run it again until it says Ready.
5. **Change nothing else.** Don't edit other lectures, `course.json` or the generated `<CODE>_context.md` files.

## Study tasks

When the student asks for practice questions, a quiz, an oral exam, an answer from their notes, a research brief, writing feedback or an outline:

1. Run the matching command: `practice`, `ask`, `oral`, `research`, `review` or `outline` (see `npm run lode`). If the student didn't name the course, use the only folder in `courses/`, or ask which one.
2. The command writes a task file and prints its path. Read it and do exactly what it says: which files to read, the rules, and where to save the result.
3. For quizzes and oral exams, talk with the student in the chat, one question at a time, and wait for each answer. Grade with the rules in the task. `npm run lode -- grade <score>…` gives the Italian grade.
4. Use only the files the task names. Don't answer from general knowledge where the task says notes only, and never invent sources: for research, cite only the papers that `sources` found, then run `cites`.

The commands that need no AI (`cards`, `formulas`, `deadlines`, `plan`) just run. Tell the student where the file was saved.

## Working on the code

- **Layout:**
  - `src/cli.ts` holds the commands.
  - `src/pipeline/` turns a recording into checked notes and the course guide.
  - `src/study/` holds the study, research and writing tools.
  - `rules/CONTEXT_RULES.md` is the note format.
  - `app/` is the browser app (Next.js, Postgres in Docker) and `extension/` its browser extension. The app imports `src/pipeline/`, so run `npm run typecheck` and `npm test` in `app/` too after changing it.
  - `reference/merge_lectures.py` is the original merge script that `src/pipeline/merge.ts` must match byte for byte.
- **Running it:** Node 24 runs the TypeScript directly, so the command-line tool has no build step. Code must use only erasable TypeScript syntax: no enums, no parameter properties.
- **Before you finish:** run `npm run typecheck` and `npm test`.
- **No AI calls in the code.** lode-os must never call a model or need an AI API key: AI work goes into task files (`src/study/tasks.ts`) or the notes request (`src/pipeline/notes.ts`).
- **Keep the note format stable.** Don't change `CONTEXT_RULES.md`, the six section headings, the header line or the completion line without updating the check, the merge and the tests together: existing course folders depend on them.
- **Never commit what's in `courses/`, recordings or `.env`.** They hold people's lectures and keys.
