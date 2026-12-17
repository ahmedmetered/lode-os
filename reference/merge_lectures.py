#!/usr/bin/env python3
"""
merge_lectures.py
-----------------
Merges standalone per-lecture Markdown files (e.g., DAM_w01_1.md,
test_lecture_w01_1_context.md) in chronological order into two synchronized
course files:

  1. <CourseName>_context.md
     Full scientific + administrative master study guide for studying / NotebookLM.

  2. <CourseName>_non_scientific_context.md
     Lightweight context log containing ONLY:
       - Lecture order & date (# === week#W,L DD/MM/YYYY ===)
       - Title of Topic(s) Discussed
       - Slides / Materials Covered
       - Administrative News & Discussions
     Upload THIS lightweight file to future CONTEXT sessions to maintain full
     course continuity across 50+ lectures with zero context bloat.

Also verifies that every lecture ends with the `[CONTEXTUALIZATION COMPLETE]`
sentinel to catch mid-generation crashes or truncations before they go unnoticed.

Usage:
  1. Place this script inside your course folder (e.g., `DAM/merge_lectures.py`).
  2. Put individual lecture `.md` files in `DAM/lectures/` (or directly in `DAM/`).
  3. Run:
       python merge_lectures.py --strict
     Optional flags:
       python merge_lectures.py --course DAM
       python merge_lectures.py --dir path/to/lectures
"""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path
from typing import NamedTuple

LECTURE_HEADER_RE = re.compile(
    r"^#\s*===\s*week#(\d+)\s*,\s*(\d+)\s+(\d{2}/\d{2}/\d{4})\s*===\s*$",
    re.MULTILINE,
)

SECTION_HEADER_RE = re.compile(r"^##\s+(.+?)\s*$", re.MULTILINE)

SENTINEL_MARKER = "[CONTEXTUALIZATION COMPLETE]"

# Matches per-lecture filenames even if a tool adds "_lecture" or "_context",
# e.g., DAM_w01_1.md, TEST_w02_1_context.md, test_lecture_w01_1_context.md
PER_LECTURE_NAME_RE = re.compile(
    r"^([A-Za-z0-9\-]+?)(?:_lecture)?_w\d+_\d+(?:_context)?\.md$",
    re.IGNORECASE,
)

WEEK_TOKEN_RE = re.compile(r"(?:^|[_\-\s])(?:w\d+[_\-]\d+|week)", re.IGNORECASE)

IGNORED_EXACT_NAMES = {
    "context_rules.md",
    "skill.md",
    "readme.md",
}

NON_SCIENTIFIC_MATCHERS = (
    ("Title of Topic(s) Discussed", ("title of topic", "topics discussed")),
    ("Slides / Materials Covered", ("slides", "materials covered", "parts of slides")),
    ("Administrative News & Discussions", ("administrative news", "logistics")),
)


class LectureEntry(NamedTuple):
    week: int
    order: int
    date_str: str
    date_sort_key: tuple[int, int, int]
    tag: str
    raw_content: str
    source_file: str
    has_sentinel: bool


def parse_date_sort_key(date_str: str) -> tuple[int, int, int]:
    day, month, year = date_str.split("/")
    return (int(year), int(month), int(day))


def split_lectures_from_file(md_path: Path) -> list[LectureEntry]:
    text = md_path.read_text(encoding="utf-8").strip()
    if not text:
        return []

    matches = list(LECTURE_HEADER_RE.finditer(text))
    if not matches:
        return []

    entries: list[LectureEntry] = []
    for idx, match in enumerate(matches):
        start = match.start()
        end = matches[idx + 1].start() if idx + 1 < len(matches) else len(text)
        chunk = text[start:end].strip()

        week = int(match.group(1))
        order = int(match.group(2))
        date_str = match.group(3)
        tag = f"week#{week},{order} {date_str}"
        has_sentinel = SENTINEL_MARKER in chunk

        entries.append(
            LectureEntry(
                week=week,
                order=order,
                date_str=date_str,
                date_sort_key=parse_date_sort_key(date_str),
                tag=tag,
                raw_content=chunk,
                source_file=md_path.name,
                has_sentinel=has_sentinel,
            )
        )
    return entries


def extract_non_scientific_block(entry: LectureEntry) -> str:
    """Extract only date/order, topics, slides covered, and administrative news."""
    text = entry.raw_content
    sec_matches = list(SECTION_HEADER_RE.finditer(text))

    extracted_sections: dict[str, str] = {}
    for idx, match in enumerate(sec_matches):
        title = match.group(1).strip()
        title_lower = title.lower()
        body_start = match.end()
        body_end = sec_matches[idx + 1].start() if idx + 1 < len(sec_matches) else len(text)
        body = text[body_start:body_end].strip()
        body = re.sub(
            r"\n---\s*\n>\s*\*\*\[CONTEXTUALIZATION COMPLETE\]\*\*.*$",
            "",
            body,
            flags=re.DOTALL,
        ).strip()
        body = re.sub(r"\n---\s*$", "", body).strip()

        for canonical_name, keywords in NON_SCIENTIFIC_MATCHERS:
            if any(kw in title_lower for kw in keywords):
                extracted_sections[canonical_name] = body
                break

    lines = [f"# === {entry.tag} ===", ""]
    for canonical_name, _ in NON_SCIENTIFIC_MATCHERS:
        lines.append(f"## {canonical_name}")
        if canonical_name in extracted_sections and extracted_sections[canonical_name]:
            lines.append(extracted_sections[canonical_name])
        elif canonical_name == "Slides / Materials Covered":
            lines.append("- *(See Title of Topic(s) Discussed — legacy lecture entry without dedicated Slides section.)*")
        else:
            lines.append("- None discussed.")
        lines.append("")

    status_note = (
        "Complete (verified)"
        if entry.has_sentinel
        else "WARNING: Missing [CONTEXTUALIZATION COMPLETE] sentinel"
    )
    lines.append(f"*(Status: {status_note})*")
    return "\n".join(lines).strip()


def detect_course_name(base_dir: Path, md_files: list[Path]) -> str:
    """Infer CourseName from lecture filenames (e.g., DAM_w02_1.md -> DAM) or folder name."""
    prefixes: dict[str, int] = {}
    for p in md_files:
        m = PER_LECTURE_NAME_RE.match(p.name)
        if m:
            prefix = m.group(1)
            prefixes[prefix] = prefixes.get(prefix, 0) + 1
    if prefixes:
        return max(prefixes, key=prefixes.get)
    return base_dir.name


def is_master_output_file(p: Path, out_dir: Path, explicit_course: str | None) -> bool:
    name_lower = p.name.lower()
    if name_lower in IGNORED_EXACT_NAMES:
        return True
    if name_lower.endswith("_non_scientific_context.md"):
        return True
    if explicit_course and name_lower == f"{explicit_course.lower()}_context.md":
        return True
    # Only skip generic "<Course>_context.md" master files (no week/wW_L token in filename).
    # Per-lecture files like "test_lecture_w01_1_context.md" contain a week token and ARE kept!
    if name_lower.endswith("_context.md") and not WEEK_TOKEN_RE.search(name_lower):
        return True
    return False


def discover_lecture_files(
    base_dir: Path,
    out_dir: Path,
    explicit_dir: Path | None,
    explicit_course: str | None,
) -> list[Path]:
    if explicit_dir is not None:
        search_dir = explicit_dir
    else:
        lectures_subdir = base_dir / "lectures"
        search_dir = lectures_subdir if lectures_subdir.is_dir() else base_dir

    if not search_dir.exists():
        raise FileNotFoundError(f"Lecture directory not found: {search_dir}")

    files = []
    for p in sorted(search_dir.glob("*.md")):
        if is_master_output_file(p, out_dir, explicit_course):
            continue
        files.append(p)
    return files


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Merge standalone lecture .md files into full and lightweight non-scientific context files."
    )
    parser.add_argument(
        "--course",
        type=str,
        default=None,
        help="Course prefix for output files (e.g., DAM -> DAM_context.md). Auto-detected if omitted.",
    )
    parser.add_argument(
        "--dir",
        type=Path,
        default=None,
        help="Directory containing standalone per-lecture .md files (defaults to ./lectures if it exists, else current dir).",
    )
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=None,
        help="Directory where merged files will be written (defaults to script's parent directory).",
    )
    parser.add_argument(
        "--strict",
        action="store_true",
        help="Abort without writing outputs if any lecture is missing the [CONTEXTUALIZATION COMPLETE] sentinel.",
    )
    args = parser.parse_args()

    script_dir = Path(__file__).resolve().parent
    out_dir = args.out_dir.resolve() if args.out_dir else script_dir

    try:
        md_files = discover_lecture_files(
            script_dir,
            out_dir,
            args.dir.resolve() if args.dir else None,
            args.course,
        )
    except FileNotFoundError as exc:
        print(f"[ERROR] {exc}", file=sys.stderr)
        return 1

    if not md_files:
        print("[ERROR] No standalone lecture .md files found.")
        print("Place individual lecture files (e.g., DAM_w01_1.md) inside ./lectures/ or this folder and re-run.")
        return 1

    course_name = args.course or detect_course_name(out_dir, md_files)

    lectures_by_key: dict[tuple[int, int, str], LectureEntry] = {}
    duplicates: list[str] = []

    for md_path in md_files:
        parsed = split_lectures_from_file(md_path)
        if not parsed:
            print(f"[SKIP] {md_path.name} (no '# === week#W,L DD/MM/YYYY ===' header found)")
            continue
        for entry in parsed:
            key = (entry.week, entry.order, entry.date_str)
            if key in lectures_by_key:
                duplicates.append(
                    f"{entry.tag} (duplicate in {md_path.name}; overwriting {lectures_by_key[key].source_file})"
                )
            lectures_by_key[key] = entry

    if not lectures_by_key:
        print("[ERROR] Found .md files, but none contained valid '# === week#W,L DD/MM/YYYY ===' headers.")
        return 1

    sorted_lectures = sorted(
        lectures_by_key.values(),
        key=lambda e: (e.week, e.order, e.date_sort_key),
    )

    incomplete = [e for e in sorted_lectures if not e.has_sentinel]
    if incomplete:
        print("\n[WARNING] The following lecture(s) are MISSING the [CONTEXTUALIZATION COMPLETE] sentinel:")
        for e in incomplete:
            print(f"  - {e.tag} (from {e.source_file}) -> Verify it was not truncated/crashed!")
        if args.strict:
            print("\n[ABORTED] --strict mode enabled. Fix incomplete lectures before merging.", file=sys.stderr)
            return 2

    if duplicates:
        print("\n[NOTICE] Duplicate lecture identifiers detected:")
        for msg in duplicates:
            print(f"  - {msg}")

    full_context_text = "\n\n---\n\n".join(e.raw_content for e in sorted_lectures) + "\n"
    full_out_path = out_dir / f"{course_name}_context.md"
    full_out_path.write_text(full_context_text, encoding="utf-8")

    non_sci_header = (
        f"# {course_name} — Non-Scientific Context Log\n\n"
        f"> Auto-generated by `merge_lectures.py`. Contains only lecture dates/order, topics discussed, "
        f"slides/materials covered, and administrative news across **{len(sorted_lectures)} lecture(s)**. "
        f"Upload this lightweight file in future `CONTEXT` runs to preserve course continuity without context bloat.\n"
    )
    non_sci_blocks = [extract_non_scientific_block(e) for e in sorted_lectures]
    non_sci_text = non_sci_header + "\n---\n\n" + "\n\n---\n\n".join(non_sci_blocks) + "\n"
    non_sci_out_path = out_dir / f"{course_name}_non_scientific_context.md"
    non_sci_out_path.write_text(non_sci_text, encoding="utf-8")

    full_words = len(full_context_text.split())
    non_sci_words = len(non_sci_text.split())

    print("\n=== Merge Summary ===")
    print(f"Course:               {course_name}")
    print(f"Lectures merged:      {len(sorted_lectures)}")
    print(f"Latest lecture:       {sorted_lectures[-1].tag}")
    print(f"Sentinel verified:    {len(sorted_lectures) - len(incomplete)}/{len(sorted_lectures)}")
    print(f"Full context:         {full_out_path.name} ({full_words:,} words)")
    print(f"Non-scientific log:   {non_sci_out_path.name} ({non_sci_words:,} words)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
