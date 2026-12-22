// Limits both the browser and the server check.

/** Largest PDF: Claude takes 32 MB per request, which is about 24 MB of PDF once encoded. */
export const MAX_PDF_BYTES = 24 * 1024 * 1024;

/** The longest transcript taken: over five hours of talk. */
export const MAX_TRANSCRIPT_CHARS = 300_000;
