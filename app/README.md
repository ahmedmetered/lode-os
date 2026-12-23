# Lode, the app

The same idea as the command-line tool one folder up, as an app in your browser: your courses, lectures, notes, flashcards, practice, exams, study plan, research and writing in one place. It runs on your own computer, for one person. There is no sign-in, and it runs no AI itself: the AI app you already use reads your lectures through a connector and saves its work here.

## Set up

Claude Code can do this for you: see [Set up the app with Claude](../README.md#set-up-the-app-with-claude). By hand, you need:

- **Node.js 24 or newer**
- **Docker Desktop** (or Docker with Compose), running. Lode keeps its database there.
- **Chrome or Edge**, up to date, if you want recordings turned into text in the browser.

```sh
git clone https://github.com/ahmedmetered/lode-os.git
cd lode-os/app
npm install
npm run setup    # writes .env, starts the database, builds the app
npm start        # opens on http://localhost:3400; Ctrl+C stops it
```

Next time, `npm start` is enough. The database container keeps running in Docker and starts again with it; `docker compose stop` stops it.

After an update (`git pull`), run `npm install` and `npm run setup` again. Your `.env`, database and files stay, and changes to the database are applied by themselves. Notes already in Lode aren't touched.

## Connect your AI

For Claude Code:

```sh
claude mcp add --transport http --scope user lode http://localhost:3400/api/mcp
```

Then type `/mcp` in Claude Code, connect `lode`, and press **Allow** on the page that opens. Cursor, VS Code and other apps on your computer that can add an MCP server over HTTP take the same address. The flow has been tried for real with Claude only.

Besides writing notes, questions and reports, your AI can run Lode for you when you ask it in the chat:

- create, change and delete courses, and delete lectures, slides and past exams;
- correct a section of the notes, restore the original, or ask for new notes;
- keep the timetable, exams, deadlines and study plan, and tick off what you've studied;
- quiz you on flashcards and save how it went, and keep your libretto;
- change the outline of a report, and your study time.

Deleting takes two steps: Lode first answers with what would go and tells your AI to show you, and only then accepts the deletion. It is your AI app that has to ask you, so read before you say yes. Letting other apps in, and the codes that connect them, stay in Lode.

**Connected before 23 December 2026?** You allowed less then. Press "Disconnect your AI" in Settings and connect again to read what it can do now.

Each page in Lode then gives you a sentence to paste, such as "Write the notes for SIG W3 L1". What your AI reads goes to that AI's provider, under your account there.

## Add a lecture

On a course's page, give the date and one of these:

- **A recording.** The browser turns it into text on your computer. The first time, it downloads a speech model of about 380 MB from Hugging Face (Cohere Transcribe 2 Nano). It needs WebGPU.
- **A transcript**, as text or subtitles (`.txt`, `.vtt`, `.srt`).
- **Only the slides.** The notes are then marked as made from slides.

Two more ways in:

- **The browser extension** in [`../extension`](../extension) brings recordings, slides, past exams and announcements from the course's own pages.
- **The Claude Code skill** (Settings, "If you use Claude Code") transcribes recordings from the terminal, with Whisper.

Notes you already made with the command-line tool can be brought in:

```sh
npm run import:course -- --code SIG --title "Signals and Systems" --dir ../courses/SIG/lectures --transcripts ../courses/SIG
```

Lectures that already have notes in Lode keep them. Add `--replace` to put the imported ones in their place.

## Your data

- The database is in the Docker volume `lode-os_db`. `docker compose down` keeps it; **`docker compose down -v` deletes it**.
- Slides and past exams are in `app/data`.
- `.env` holds the database's two secrets. Keep it: the database was made with them.

To back up, copy `data` and `.env`, and save the database:

```sh
docker compose exec db pg_dump -U postgres -f /tmp/lode.sql postgres
docker compose cp db:/tmp/lode.sql lode-backup.sql
```

## Settings

All in `.env`, all optional (see [`.env.example`](.env.example)): `OPENALEX_API_KEY` for the paper search in Research, `LODE_DATA` for another folder, `LODE_DB_PORT` with `LODE_DB_URL` if port 3401 is taken. To use another port for the app, set `PORT` in the terminal and `SITE_URL` in `.env`.

## Beyond this computer

`npm start` listens on this computer only, and Lode answers only to `localhost` or the address in `SITE_URL`. **There is no sign-in: anyone who can open Lode can read and change everything in it.**

AI websites such as claude.ai and ChatGPT connect from the internet, so they can't reach it. To make that work you would put Lode behind an https address of your own, set `SITE_URL` to it, and have your proxy ask for a password on every page. Leave open only `/api/mcp`, `/api/oauth/` and `/.well-known/`, which the AI app calls and which check its own key. `/connect`, where access is allowed, must stay behind the password. This setup has not been tested.

## Working on the code

```sh
npm run dev               # the app with live reload, the database and the worker
npm test
npm run typecheck
npm run check:connector   # every connector tool against the running app; needs a Lode with no courses
```

- `src/app`: the pages and API routes. `src/lib`: everything behind them. `src/components`: shared parts of the pages.
- `src/lib/claude-tools.ts`, `claude-study-tools.ts` and `claude-manage-tools.ts`: the connector's tools; the last one changes and deletes. `claude-auth.ts`: how an AI app is let in.
- `src/transcribe`: speech to text in the browser. `npm run public` builds it for the app and the extension.
- `scripts/worker.ts` reads the text of new PDFs and deletes unused uploads. `npm start` runs it next to the app.
- `db/schema.sql` is the database as it was first made, and Postgres reads it only once. To change the database, add the next numbered file to `db/updates`: `npm run setup` and `npm start` apply the ones a database hasn't had, each in one transaction. Then make `src/lib/database.types.ts` again; its first line says how.
- `../src/pipeline`: the notes format, its check and the merge, shared with the command-line tool.
- Every text exists in English and Italian (`src/lib/messages*.ts`); a test compares them.
