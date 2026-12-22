import { notFound } from "next/navigation";
import { course as getCourse } from "@/lib/data";
import { getT } from "@/lib/i18n";
import AskClaude from "@/components/AskClaude";
import { claudeConnected } from "@/lib/claude-auth";
import CourseHeader from "@/components/CourseHeader";

export async function generateMetadata() {
  return { title: (await getT()).t.ask.title };
}

export default async function Ask({ params }: { params: Promise<{ id: string }> }) {
  const { t } = await getT();
  const c = await getCourse(Number((await params).id));
  if (!c) notFound();
  const claude = Boolean(await claudeConnected(c.user_id));

  return (
    <>
      <CourseHeader course={c} current="/ask" t={t} />
      <p className="muted mb-6 max-w-[62ch] text-[1.02rem]">{t.ask.intro}</p>
      <AskClaude say={t.ownClaude.say.ask(c.code, c.id)} connected={claude} t={t} hint={t.ownClaude.askQuestion} />
    </>
  );
}
