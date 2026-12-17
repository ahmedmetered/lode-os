# Writing notes for a waiting lecture

`npm run lode -- add … --notes-by claude-code` leaves a lecture waiting in `courses/<CODE>/work/wNN_L/` with `status.json` saying `"state": "waiting_for_notes"`.

When asked to write the notes for a waiting lecture:

1. Find the waiting lecture: a `status.json` under `courses/*/work/*/` with state `waiting_for_notes` (or `needs_review`). If there is more than one, ask which.
2. Read `request/system.md`. These are the rules, and you must follow them exactly. Then read `request/user.md` (the course, the earlier-lectures log and the transcript), and every PDF in `request/slides/`.
3. Write the complete lecture file as the rules describe it. Line 1 is the exact header, then the six sections, then the completion line. Write nothing before or after it. Save it as `request/notes.md`.
4. Run `npm run lode -- deliver --course courses/<CODE> --lecture W<N>L<L> --file <that path>`. If it reports errors, fix the file and run it again.
5. Don't edit other lectures, `course.json` or the generated `<CODE>_context.md` files.
