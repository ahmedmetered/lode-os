// Opens one of the student's own course files (a PDF brought from the course page).
import { database, STUDENT } from "@/lib/db";
import { servePdf } from "@/lib/serve-pdf";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = STUDENT;
  const { data } = await database().from("course_files").select("name, file_path").eq("id", Number((await params).id)).maybeSingle();
  return servePdf(userId, data);
}
