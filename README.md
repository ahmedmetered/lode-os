# lode-os

Turn a lecture recording and its slides into checked study notes. Each new lecture also updates one study guide for the whole course. Study tools then work on top of those notes: practice questions, an oral exam, flashcards, a formula sheet, deadlines, a study plan, and research and writing help.

There are two ways to use it, both on your own computer:

- **The command line**, described below: files in folders, and your coding agent does the work.
- **[The app](app/README.md)**, in your browser: courses, notes, flashcards, practice, exams, a study plan, research and writing in one place. It needs Docker. Your AI app connects to it and saves its work there. It can also run the app when you ask it to: courses, calendar, study plan, flashcard reviews and settings. A [browser extension](extension/README.md) brings recordings and slides from your university's pages.

Neither ever calls an AI model itself. The AI work (writing the notes, practice questions, oral exams, research, writing feedback) is done by the coding agent you already use: Claude Code, Codex, Cursor, Gemini CLI or another. lode-os prepares each job as a task file, your agent does it, and lode-os checks the result.

So there is no AI bill from lode-os: the AI work runs on your own agent subscription. The only optional paid service is AssemblyAI for transcription, and you can transcribe on your own computer for free instead.

## Set up the app with Claude

You don't have to type the setup commands yourself: [Claude Code](https://code.claude.com/docs/en/overview) can do it.

1. **Install three things:** Claude Code, [Node.js](https://nodejs.org) 24 or newer, and [Docker Desktop](https://www.docker.com/products/docker-desktop/). Open Docker Desktop once and leave it running. If you get stuck on one, ask Claude Code for help with it.
2. **Open a terminal, type `claude`, and paste this:**

   > Set up the lode-os app on this computer. Download https://github.com/ahmedmetered/lode-os into my home folder, then follow "Setting up the app for someone" in its AGENTS.md. Explain each step in plain words, and ask me before you install anything else.

3. **Do the two steps Claude can't do for you,** when it tells you to: start Lode in a terminal window of your own, and press **Allow** to let Claude save its work there.

Then open http://localhost:3400, add a course and a lecture, and paste the sentence Lode gives you into Claude Code.

**After a restart:** open Docker Desktop, then run `npm start` in the `lode-os/app` folder, or ask Claude for the exact command.

Use Claude Code, not the claude.ai website, which can't reach your computer. Other coding agents can follow the same steps, but the connection has only been tried with Claude. To do it by hand, see [the app's README](app/README.md).

## What you get per lecture

Each lecture becomes one Markdown file in a fixed six-part format (`rules/CONTEXT_RULES.md`):

1. Topics discussed
2. Slides covered (which deck, which slide ranges)
3. Kind of session
4. Administrative news (deadlines, room changes, exam rules)
5. Exam and project tips
6. The technical deep-dive: the spoken explanation checked against the slides, with formulas in LaTeX

Every file is checked against that format: the exact first line, all six sections present and filled in, and the completion line at the end. If the check fails, the lecture stays out of the course guide and the problems are listed, so your agent can fix the file and hand it back.

After each lecture, the course folder is rebuilt with two files:

- `<CODE>_context.md`: every lecture in order. This is the study guide, and it works well as a NotebookLM source.
- `<CODE>_non_scientific_context.md`: only the topics, slides, admin news and tips. The next lecture's request includes it, so your agent knows what came before without re-reading every deep-dive.

## Set up the command line

You need:

- **A coding agent** that can read files and run commands: Claude Code, Codex, Cursor, Gemini CLI or similar. It must be able to read PDFs if you have slides.
- **Node.js 24 or newer.**
- **FFmpeg** on your PATH. On Windows: `winget install Gyan.FFmpeg`. On macOS: `brew install ffmpeg`.

```sh
git clone https://github.com/ahmedmetered/lode-os.git
cd lode-os
npm install
cp .env.example .env   # only needed for AssemblyAI or an OpenAlex key
```

Keys (both optional):

| Key | Used for |
|---|---|
| `ASSEMBLYAI_API_KEY` | Speech to text on AssemblyAI's EU endpoint. Without it, use `--transcriber local`. |
| `OPENALEX_API_KEY` | Finding papers for `research`. A free key gives you your own daily limit. |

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
4. Writes a request for the notes to `work/w04_1/request/`: the rules, the slides, the transcript and the log of earlier lectures.

Then open the repo in your agent and say:

> Write the notes for the waiting lecture.

`AGENTS.md` tells the agent what to do. It writes the notes and hands them back with `deliver`, which:

1. checks them against the format;
2. saves `lectures/SIG_w04_1.md`;
3. rebuilds the course guide.

If the check fails, the agent gets the list of problems, fixes the file and delivers again.

Each lecture keeps its working files in `work/w04_1/`. A finished transcript is reused, so you never transcribe the same lecture twice.

Other options:

- `--transcript file.txt`: use a transcript instead of a recording.
- `--transcriber local`: transcribe on your own computer, free (see below).
- `--dry-run`: show what would happen, and spend nothing.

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

Commands marked **task** write a task file to `<course>/study/tasks/` and print what to tell your agent, for example *"Do the task in courses/SIG/study/tasks/oral-20261217-1030.md"*. The task names the files to read, the rules and where to save the result. You can also just ask your agent ("give me an oral exam on SIG"): `AGENTS.md` tells it to run the command and follow the task.

| Command | What it does | |
|---|---|---|
| `practice --course <dir> [--lecture W3L1] [--count 5] [--past-paper exam.pdf]…` | Exam-style questions with model answers, each pointing to the lecture and slide. With past papers, they match their style. Afterwards the agent can quiz you, one question at a time, and mark your answers on the Italian 18–30 scale. | task |
| `ask --course <dir> "question"` | Answers from your notes only, citing the lectures used. The lectures that mention the question's words most are listed first. If the notes don't cover the question, the agent says so. | task |
| `oral --course <dir> [--lecture W3L1] [--count 5]` | An oral exam in the chat with an old-school professor. Your answers are marked against key points you never see. A thin answer gets one follow-up. You get a grade at the end, and "30 e lode" only without follow-ups. | task |
| `cards --course <dir>` | Flashcards from the bold points of the deep-dive and the exam tips, as a CSV for Anki. | |
| `formulas --course <dir>` | Every display formula in the notes, labelled with what it belongs to. | |
| `deadlines --course <dir>` | Dated items from the admin news, as an `.ics` file with a reminder the day before. | |
| `plan --course <dir>… [--minutes 120] [--days 1,2,3,4,5]` | A day-by-day plan up to each course's exam. It covers a first pass on every lecture, a review pass, an exam-tips sheet and a timed mock, spread over your study days. | |
| `grade <score>… [--followup]` | Turns 0–100 scores into the Italian grade, so agents (and you) grade the same way. | |

## Research and writing

| Command | What it does | |
|---|---|---|
| `research "question" [--kind report\|thesis\|paper\|presentation]` | A cited literature brief. The agent plans searches from several angles, finds papers with `sources`, and writes the brief from their abstracts: themes, debates, gaps, research questions, an outline and what to read first. Then `cites` removes any citation to a paper that wasn't found. | task |
| `sources "search" … --out papers.json [--from-year 2018]` | Finds up to 20 papers with abstracts on [OpenAlex](https://openalex.org), numbered. | |
| `cites brief.md --sources papers.json` | Removes citations that point past the papers found. | |
| `review draft.md [--sources papers.json]` | Feedback on your own writing: structure, claims that need a source, clarity and flow, and some sentences rewritten tighter. With `--sources`, it says which papers could back which claim. | task |
| `outline --title "…" [--kind report\|presentation] [--course <dir>] [--sources …]` | Plans a report (by word count) or a presentation (by slides) from the assignment, your notes and your sources. | task |

## Course folder

```
courses/SIG/
  course.json                     code, title, language, start date, exam date
  lectures/SIG_w04_1.md           one file per lecture
  SIG_context.md                  the full study guide
  SIG_non_scientific_context.md   the light log
  costs.jsonl                     transcription minutes and cost
  work/w04_1/                     audio, transcript, attempts, status
  study/                          cards.csv, formulas.md, deadlines.ics, plan.md, practice-*.md, oral-*.md
  study/tasks/                    the task files for your agent
```

`courses/` and recordings are git-ignored, so your material stays on your computer. Where your data goes:

- **AssemblyAI** (EU endpoint) receives the audio for transcription.
- **Your agent's provider** sees what your agent reads: the transcript, the slides and the notes. That's whichever provider you already use.
- **OpenAlex** receives the search terms for `research`.
- With `--transcriber local`, nothing goes to AssemblyAI.

## Costs

lode-os itself costs nothing to run.

- **AI work:** runs on your own agent's subscription or plan.
- **Transcription:** free with `--transcriber local`. With AssemblyAI, it's $0.23 an hour with speaker labels at list price, so about $0.35 for a 90-minute lecture.

`npm run lode -- costs --course <dir>` shows the minutes transcribed and what AssemblyAI cost.

## Tests

```sh
npm test
npm run typecheck
```

The tests never call an API. If Python is installed, one test also checks that the TypeScript merge gives byte-for-byte the same output as `reference/merge_lectures.py`.

The app has its own tests: see [its README](app/README.md#working-on-the-code).

## Credits

- `rules/CONTEXT_RULES.md` and `reference/merge_lectures.py` are the original lecture-notes workflow that this project automates. They were written by Ali Tarif and are included with his permission.
- The oral exam's professor and its grading rules come from Interrogami, by the same author as this repo.
- The research flow follows ideas from [STORM](https://github.com/stanford-oval/storm) (MIT) and [PaperQA](https://github.com/Future-House/paper-qa) (Apache-2.0). No code was copied from either.
- The writing checklist puts the principles taught in Stanford's *Writing in the Sciences* course into our own words.

## Licence

MIT. See [LICENSE](LICENSE).
