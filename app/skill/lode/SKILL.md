---
name: lode
description: Turns a university lecture recording on this computer into a transcript in Lode, then writes its notes there. Use when the student has a lecture recording (audio or video file) for Lode, or asks to transcribe a lecture, add a lecture to Lode, or write notes from a recording.
---

# Lode: from a recording to notes

The recording is transcribed on the student's computer. It is never uploaded: only the text goes to Lode, straight from the script. Don't print the transcript in the chat and don't type it into a tool.

You need two things:

- the Lode connector, with the tools `list_courses` and `start_transcript`. If they are missing, tell the student to connect Lode (the address is in Lode, under Settings, Your AI).
- a way to run commands on the student's computer, where the recording is. If you can't, tell the student to add the recording on the course's page in Lode instead: the browser transcribes it there.

## Steps

1. Find the recording. If several files could be meant, ask which one.
2. Call `list_courses`. Work out the course and the lecture's date from what the student said and the file's name. Ask only if you can't tell. Don't guess a date.
3. Call `start_transcript` with the course and the date. It gives an upload link that works once, for six hours.
4. Run the script in this skill's folder, in the background because it takes a while (about as long as the lecture on a slow computer, much less with a graphics card):

   ```
   uv run scripts/transcribe.py "<recording>" --language it --send "<upload link>"
   ```

   `--language` is the language spoken in class: `it` or `en`. Leave it out if you don't know. The first run downloads a speech model of about 1.6 GB: say so before starting.

   If `uv` isn't installed, use `python -m pip install faster-whisper` and then `python scripts/transcribe.py …`. Ask the student before installing anything.
5. The script prints its progress, and at the end the lecture's id in Lode. If it stops, run the same command again: it carries on from where it was. If only the sending fails, the transcript stays next to the recording as a `.lode.txt` file; get a new link and run the command again.
6. Write the notes: `get_lecture` with that id (every part), `read_pages` for every page of every slide deck, then `save_notes`.
7. Tell the student the notes are in Lode.

For several recordings, do them one after the other.
