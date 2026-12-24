import { LESSONS } from "@/lib/learn/content";
import { LessonClient } from "./LessonClient";

export function generateStaticParams() {
  return LESSONS.map((l) => ({ slug: l.slug }));
}

export default function LessonPage() {
  return <LessonClient />;
}
