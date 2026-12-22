# Lode browser extension (Chrome, Edge, Brave)

Brings a course into Lode from the university's own pages, without downloading anything: recordings, slides, past exams, announcements, due dates, lessons and exam dates. Webex and PoliMi's recordings archive are supported; tested on stand-ins built from the real pages, not yet with a recording from the real ones.

## Install

Set up the app first (`npm run setup` in `app`): that also builds the `transcribe` folder here.

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Choose **Load unpacked** and pick this `extension` folder.
3. In Lode, open **Settings → Browser extension → Make a code**. Copy the code (it is shown once).
4. Click the Lode icon in the toolbar, check Lode's address (`http://localhost:3400`) and paste the code.

## What it reads

| Page | What Lode gets |
|---|---|
| A course page on WeBeep (Moodle) | PDFs from folders and single files, by folder, as materials or past exams; the notice board's announcements; assignment due dates. Offers to add the course if Lode doesn't have it. |
| PoliMi's Agenda (Servizi online) | Weekly lessons with rooms, and exam dates for this month and the three after it, with whether you are enrolled. Pressing it again updates an enrolment that changed. |
| Recordings archive, Webex, a page with a file | The recordings you tick. You can add the lecture's slides from the materials. |

- `course.js` holds both page readers. Each runs inside the student's own page, only when they press the icon, and only sends what they tick.
- The reader opens the course's sections, folders and announcements with the student's own session, five pages at a time. Discussions in other forums, which other students write, are not read.
- **Check all my courses** (on any page of the site, once a course is in Lode) reads every linked course one after another and lists what is new under each.
- Pressing the icon again brings only what is new. A due date that moved is updated. Files that aren't PDFs stay on the site, and the panel says how many.
- The agenda is read from its list view, then put back to the view it was in. It doesn't touch the agenda's sign-in token.
- The course and agenda readers were tried on one real WeBeep course and a real agenda; sending was tested on stand-in pages.

## How it works

- Clicking the icon opens Lode in the browser's side panel (`send.html`), which stays open while you change page or tab. Keep it open until sending finishes.
- `page.js` shows the course and the agenda in the panel; `send.js` handles recordings, the connection and sending.
- It reads a page only when you press the icon there. Recordings from several pages collect in one list.
- `find.js` looks on the lecture page for `<video>` and `<audio>` files, links to media files, and Moodle file links whose icon says video or audio. It looks again for a few seconds, because players often load late, and there is a **Search again** button.
- **Webex** (`*.webex.com`): the extension asks Webex for the recording the way Webex's own Download button does, and takes the MP3, which is much smaller than the video. If the professor turned downloads off (`preventDownload`), it refuses.
- **PoliMi's recordings archive** (RecMan, linked from a course's Recordings section on WeBeep): lists every recording on the page with its date and length. Webex's address format is not a published interface, so it can change without notice.
- A player embedded from another site is offered with "Look there too"; Chrome asks for permission for that site.
- Each recording gets a date (read from its name when it is there). When the day already has a lecture, you choose to add this one next to it (the default) or replace that one. The server refuses a request that doesn't say which.
- The file is read **in your browser**, where you are already signed in, so the extension never needs your university password. The extension asks Lode whether the lecture would be accepted (`POST /api/extension/queue` with `check`), turns the recording into text on this computer (`transcribe/`, built from `app/src/transcribe` by `npm run public` in `app`; it needs WebGPU and downloads a 380 MB model once), and sends only the text. PDFs go to `PUT /api/extension/upload`.
- A page or sign-in form answering instead of a recording is refused, not sent.
- Streamed video (`blob:`, `.m3u8`, `.mpd`), as Teams may use, can't be sent: there is no file to read. The panel then shows the site, the kind of stream, and whether it sees a download button.

## Security

- The code is a random 32-character token. Lode stores only its SHA-256, so it can't be read back; making a new code replaces the old one.
- Anyone with the code can add lectures and course material to your Lode, so keep it private. It is kept in the extension's local storage.
- The extension's API routes accept only that code: no cookies, no cross-site session.
