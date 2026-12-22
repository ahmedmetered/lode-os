// Live status of the lectures still in progress, polled by the course and home pages.

import { activeLectures } from "@/lib/data";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(
    (await activeLectures()).map((l) => ({
      id: l.id, course_id: l.course_id, state: l.state,
      progress: l.progress, message: l.message, updated_at: l.updated_at,
    })),
  );
}
