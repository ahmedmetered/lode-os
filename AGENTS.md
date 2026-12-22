# Instructions for AI agents

These instructions are for any coding agent working in this repo: Claude Code, Codex, Cursor, Gemini CLI or another. `CLAUDE.md` and `GEMINI.md` only point here.

This repo holds a command-line tool (`src/`) and an app for the browser (`app/`, with its own [README](app/README.md)). Everything up to "Working on the code" is about the command-line tool, which has no server to start. Run commands with `npm run lode -- <command>`; `npm run lode` alone lists them.

lode-os never calls an AI model: **you are the AI.** Its commands prepare the work and check the results; you do the thinking.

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
