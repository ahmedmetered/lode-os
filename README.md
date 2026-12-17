# lode-os

Turn a lecture recording and its slides into checked study notes. Each new lecture also updates one study guide for the whole course. Study tools then work on top of those notes: practice questions, an oral exam, flashcards, a formula sheet, deadlines, a study plan, and research and writing help.

It runs on your computer from the command line. You bring your own keys, or no keys at all (see [Without API keys](#without-api-keys)).

## What you get per lecture

Each lecture becomes one Markdown file in a fixed six-part format (`rules/CONTEXT_RULES.md`):

1. Topics discussed
2. Slides covered (which deck, which slide ranges)
3. Kind of session
4. Administrative news (deadlines, room changes, exam rules)
5. Exam and project tips
6. The technical deep-dive: the spoken explanation checked against the slides, with formulas in LaTeX

Every file is checked against that format: the exact first line, all six sections present and filled in, and the completion line at the end. If the check fails, Claude gets one retry with the problems listed. If it fails again, the lecture is set aside for review and kept out of the course guide.

After each lecture, the course folder is rebuilt with two files:

- `<CODE>_context.md`: every lecture in order. This is the study guide, and it works well as a NotebookLM source.
- `<CODE>_non_scientific_context.md`: only the topics, slides, admin news and tips. The next lecture's request includes it, so Claude knows what came before without paying to re-read every deep-dive.

## Setup

You need:

- **Node.js 24 or newer.**
- **FFmpeg** on your PATH. On Windows: `winget install Gyan.FFmpeg`. On macOS: `brew install ffmpeg`.

```sh
git clone https://github.com/ahmedmetered/lode-os.git
cd lode-os
npm install
cp .env.example .env   # then fill in the keys you use
```

Keys:

| Key | Used for | Needed? |
|---|---|---|
| `ANTHROPIC_API_KEY` | writing the notes, and every AI study tool | Not if you use Claude Code for the notes (see below) |
| `ASSEMBLYAI_API_KEY` | speech to text (EU endpoint) | Not if you transcribe locally |
| `OPENALEX_API_KEY` | `research`: a free key gives you your own daily limit | Optional |

## Quick start

```sh
# Once per course. Teaching weeks count from the calendar week of --start.
npm run lode -- init --course courses/SIG --code SIG --title "Signals and Systems" --start 17/09/2026 --exam 20/01/2027

# After each lecture
npm run lode -- add --course courses/SIG --recording ~/Videos/lecture.mp4 --slides ~/Downloads/L05.pdf --date 08/10/2026
```

`add` runs these steps:

1. Pulls the speech out of the recording as a small mono MP3.
2. Transcribes it, with speaker labels.
3. Works out the lecture's week and its order within that week. A second lecture on the same day becomes `W4L2`. Running the same date again replaces that lecture.
4. Asks Claude for the notes. The request carries the rules, the slide PDFs, the transcript and the log of earlier lectures.
5. Checks the result, with one retry if the check fails.
6. Saves `lectures/SIG_w04_1.md` and rebuilds the course guide.
7. Adds the real cost of the run to `costs.jsonl`.

Each lecture keeps its working files in `work/w04_1/`. If something fails, run the same command again: a finished transcript is reused, so you never pay twice for the speech.

Other options:

- `--transcript file.txt`: use a transcript instead of a recording.
- `--dry-run`: show what would be sent, and spend nothing.
- `--model claude-sonnet-5-5`: about half the cost. The default is `claude-opus-5-5`.
- `--effort low|medium|high`: how hard Claude thinks. The default is `medium`.

## Without API keys

- **Transcribe locally:** use `--transcriber local`. It's free and your audio never leaves your computer. Setup is in [Local transcription](#local-transcription).
- **Notes from your coding agent** (Claude Code or any other, on your own subscription): use `--notes-by claude-code`. The request is written to `work/<lecture>/request/` and the lecture waits. Open the repo in your coding agent (Claude Code, Codex, Cursor, Gemini CLI and so on) and say *"write the notes for the waiting lecture"*. `AGENTS.md` tells it what to do. Then hand the notes back:

  ```sh
  npm run lode -- deliver --course courses/SIG --lecture W4L1 --file notes.md
  ```

  Delivered notes go through the same check and the same course rebuild.

## Local transcription

`--transcriber local` runs [faster-whisper](https://github.com/SYSTRAN/faster-whisper) on your own computer instead of AssemblyAI.

**1. Install Python 3.9 or newer.** On Windows: `winget install Python.Python.3.12`. On macOS: `brew install python`. Check that it works with `python --version`.

**2. Install faster-whisper:**

```sh
python -m pip install faster-whisper
```

**3. Check the setup** before you run it on a whole lecture:

```sh
python -c "import faster_whisper; print(faster_whisper.__version__)"
```

**4. Run it:**

```sh
npm run lode -- add --course courses/SIG --recording lecture.mp4 --slides L05.pdf --date 08/10/2026 --transcriber local --spoken it
```

`--spoken it` (or `en`, and so on) tells Whisper the lecture's language. You can also set it once for the course with `init --spoken it`. Without it, Whisper guesses the language from the first seconds.

Things to know:

- **The first run downloads the model.** The default, `large-v3-turbo`, is over a gigabyte. The download happens once and is cached for later runs.
- **It runs on the CPU, so it's slow.** Expect it to take a good part of the lecture's length, depending on your processor. It prints progress every 10%. A rerun reuses a finished transcript, so you never transcribe the same lecture twice.
- **There are no speaker labels.** Every line is marked as one speaker. That's fine for the notes, because the professor talks most of the time.
- **FFmpeg is still needed.** It extracts the audio from the recording before Whisper starts.

Settings, in `.env`:

| Setting | What it does |
|---|---|
| `LODE_PYTHON` | The Python to run, if `python` isn't the right one (for example `py` on Windows, or the full path to a virtual environment's Python). |
| `LODE_WHISPER_MODEL` | A different model. A smaller one is faster and less accurate, for example `Systran/faster-whisper-small`. |
| `LODE_WHISPER_THREADS` | How many CPU threads to use. The default is all of them. |

## Study tools

These read the notes in `<course>/lectures/` and save what they make to `<course>/study/`.

| Command | What it does | AI? |
|---|---|---|
| `practice --course <dir> [--lecture W3L1] [--count 5] [--past-paper exam.pdf]… [--quiz]` | Exam-style questions with model answers, each pointing to the lecture and slide. With past papers, it matches their style. `--quiz` asks the questions one at a time, marks your answers out of 100 and gives the Italian 18–30 grade. | yes |
| `ask --course <dir> "question"` | Answers from your notes only and cites the lectures it used. If the notes don't cover the question, it says so. | yes |
| `oral --course <dir> [--lecture W3L1]` | An oral exam with an old-school professor. Your answers are marked against key points you never see. A thin answer gets one follow-up. You get a grade at the end, and "30 e lode" only without follow-ups. | yes |
| `cards --course <dir>` | Flashcards from the bold points of the deep-dive and the exam tips, as a CSV for Anki. | no |
| `formulas --course <dir>` | Every display formula in the notes, labelled with what it belongs to. | no |
| `deadlines --course <dir>` | Dated items from the admin news, as an `.ics` file with a reminder the day before. | no |
| `plan --course <dir>… [--minutes 120] [--days 1,2,3,4,5]` | A day-by-day plan up to each course's exam. It covers a first pass on every lecture, a review pass, an exam-tips sheet and a timed mock, spread over your study days. | no |

## Research and writing

| Command | What it does |
|---|---|
| `research "question" [--kind report\|thesis\|paper\|presentation]` | Plans searches from several angles, then finds papers on [OpenAlex](https://openalex.org). It writes a brief from their abstracts: themes, debates, gaps, research questions, an outline and what to read first. It cites only the papers it found, and removes any citation that points to a paper it didn't find. It also saves the sources as JSON. |
| `review draft.md [--sources brief.sources.json]` | Feedback on your own writing: structure, claims that need a source, clarity and flow, and some sentences rewritten tighter. With `--sources`, it says which papers could back which claim. |
| `outline --title "…" [--kind report\|presentation] [--course <dir>] [--sources …]` | Plans a report (by word count) or a presentation (by slides) from the assignment, your notes and your sources. |

## Course folder

```
courses/SIG/
  course.json                     code, title, language, start date, exam date
  lectures/SIG_w04_1.md           one file per lecture
  SIG_context.md                  the full study guide
  SIG_non_scientific_context.md   the light log
  costs.jsonl                     what each run cost
  work/w04_1/                     audio, transcript, attempts, status
  study/                          cards.csv, formulas.md, deadlines.ics, plan.md, practice-*.md
```

`courses/` and recordings are git-ignored, so your material stays on your computer. Where your data goes:

- **AssemblyAI** (EU endpoint) receives the audio for transcription.
- **Anthropic** receives the transcript, the slides and the notes.
- **OpenAlex** receives your research question's search terms.
- With `--transcriber local` and `--notes-by claude-code`, nothing goes to AssemblyAI, and the notes go only to your own assistant.

## Costs

You pay the providers directly, at their list prices:

- **Transcription:** AssemblyAI charges $0.23 an hour with speaker labels, so a 90-minute lecture costs about $0.35.
- **Notes:** the cost depends on the length of the transcript and the slides. For example, a request of 100,000 tokens in and 15,000 out costs about $0.70 with Claude Opus 5.5, and about half that with Sonnet 5.5. `--dry-run` estimates the size of the request before you pay anything.

`npm run lode -- costs --course <dir>` shows what you have actually spent. The study tools print their cost after each command.

## Tests

```sh
npm test
npm run typecheck
```

The tests use a fake Claude client and never call an API. If Python is installed, one test also checks that the TypeScript merge gives byte-for-byte the same output as `reference/merge_lectures.py`.

## Credits

- `rules/CONTEXT_RULES.md` and `reference/merge_lectures.py` are the original lecture-notes workflow that this project automates. They were written by a friend of the project and are included with their permission.
- The oral exam's professor and its grading rules come from Interrogami, by the same author as this repo.
- The research flow follows ideas from [STORM](https://github.com/stanford-oval/storm) (MIT) and [PaperQA](https://github.com/Future-House/paper-qa) (Apache-2.0). No code was copied from either.
- The writing checklist puts the principles taught in Stanford's *Writing in the Sciences* course into our own words.

## Licence

MIT. See [LICENSE](LICENSE).
