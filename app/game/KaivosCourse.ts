// Kaivos as a course.
//
// The course is derived from the level list, so the game and its course
// page can never drift apart: chapters become modules, levels become
// lessons of type "game". Lesson id = level id, module id = chapter id.
//
// Server-safe: no browser APIs in here.

import type { Course, Lesson, Module } from "../lib/course-types";
import { CHAPTERS, LEVELS, levelsInChapter } from "./Progression4D";

export const KAIVOS_COURSE_ID = "kaivos-4d";

export function buildKaivosCourse(): Course {
  const modules: Module[] = CHAPTERS.map((chapter) => ({
    id: chapter.id,
    title: chapter.name,
    description: chapter.blurb,
    lessons: levelsInChapter(chapter.id).map((level): Lesson => ({
      id: level.id,
      title: level.name,
      type: "game",
      content: {
        description: level.concept,
        game: "kaivos",
        levelId: level.id,
        href: `/game?mode=kaivos&level=${level.id}`,
        objective: level.objective,
        unlocks: level.unlocks,
      },
    })),
  }));

  const minutes = LEVELS.reduce((sum, l) => sum + l.minutes, 0);

  return {
    id: KAIVOS_COURSE_ID,
    title: "Kaivos: Play with the Fourth Dimension",
    description:
      "Learn how a 4D world bends by driving through one. Slide along W, " +
      "phase through walls, take portals across space, loop around a " +
      "circular dimension, then build and share your own world.",
    author: "Action in Love",
    difficulty: "beginner",
    estimatedHours: Math.max(0.5, Math.round((minutes / 60) * 10) / 10),
    tags: ["4D", "Topology", "Game", "Math"],
    modules,
  };
}

/** Where a level lives in the course progress record. */
export function lessonRefForLevel(
  levelId: string,
): { moduleId: string; lessonId: string } | null {
  const level = LEVELS.find((l) => l.id === levelId);
  return level ? { moduleId: level.chapter, lessonId: level.id } : null;
}
