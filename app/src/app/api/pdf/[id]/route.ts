// Opens the PDF an answer or an exam topic points to (slides, course files, past papers).
import { database, STUDENT } from "@/lib/db";
import { servePdf } from "@/lib/serve-pdf";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = STUDENT;
  const { data } = await database().from("pdf_files").select("name, file_path").eq("id", Number((await params).id)).maybeSingle();
  return servePdf(userId, data && { ...data, name: `${data.name}.pdf` });
}
