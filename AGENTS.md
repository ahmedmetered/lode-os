# Instructions for AI agents

These instructions are for any coding agent working in this repo: Claude Code, Codex, Cursor, Gemini CLI or another. `CLAUDE.md` and `GEMINI.md` only point here.

lode-os is a command-line tool, so there is no server to start. Run commands with `npm run lode -- <command>`; `npm run lode` alone lists them.

## Writing notes for a waiting lecture

`npm run lode -- add … --notes-by claude-code` leaves a lecture waiting for its notes. Any assistant can write them: the name of the flag doesn't matter.

When asked to write the notes for a waiting lecture:

1. **Find the lecture.** Look for a `status.json` under `courses/*/work/*/` whose state is `waiting_for_notes` (or `needs_review`). If there is more than one, ask which.
2. **Read the request.** In the lecture's `request/` folder:
   - `system.md` holds the rules. Follow them exactly.
   - `user.md` holds the course, the log of earlier lectures and the transcript.
   - Every PDF in `slides/` is a slide deck. If you can't read PDFs, say so: the notes depend on the slides.
3. **Write the notes.** Write the complete lecture file as the rules describe it: the exact header on line 1, the six sections, then the completion line. Write nothing before or after it. Save it as `request/notes.md`.
4. **Hand them back.** Run `npm run lode -- deliver --course courses/<CODE> --lecture W<N>L<L> --file <that path>`. If it reports errors, fix the file and run it again.
5. **Change nothing else.** Don't edit other lectures, `course.json` or the generated `<CODE>_context.md` files.

## Working on the code

- **Layout:**
  - `src/cli.ts` holds the commands.
  - `src/pipeline/` turns a recording into checked notes and the course guide.
  - `src/study/` holds the study, research and writing tools.
  - `rules/CONTEXT_RULES.md` is the note format.
  - `reference/merge_lectures.py` is the original merge script that `src/pipeline/merge.ts` must match byte for byte.
- **Running it:** Node 24 runs the TypeScript directly, so there is no build step. Code must use only erasable TypeScript syntax: no enums, no parameter properties.
- **Before you finish:** run `npm run typecheck` and `npm test`. The tests use a fake Claude client and must never call a real API.
- **Keep the note format stable.** Don't change `CONTEXT_RULES.md`, the six section headings, the header line or the completion line without updating the check, the merge and the tests together: existing course folders depend on them.
- **Never commit what's in `courses/`, recordings or `.env`.** They hold people's lectures and keys.
