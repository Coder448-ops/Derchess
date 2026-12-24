import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { LESSONS, getLesson, getNextLessonId } from "../src/lib/lessons";

describe("lessons", () => {
  it("has unique ids", () => {
    const ids = LESSONS.map((lesson) => lesson.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("has valid diagrams in every lesson section", () => {
    for (const lesson of LESSONS) {
      expect(lesson.sections.length).toBeGreaterThanOrEqual(2);
      for (const section of lesson.sections) {
        expect(section.text.length).toBeGreaterThan(40);
        if (section.fen) {
          expect(() => new Chess(section.fen)).not.toThrow();
        }
      }
    }
  });

  it("links lessons in order", () => {
    expect(getLesson(LESSONS[0].id)?.id).toBe(LESSONS[0].id);
    expect(getNextLessonId(LESSONS[0].id)).toBe(LESSONS[1].id);
    expect(getNextLessonId(LESSONS[LESSONS.length - 1].id)).toBeNull();
  });
});
