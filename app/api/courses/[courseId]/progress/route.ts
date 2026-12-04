import { NextResponse } from "next/server";
import {
  updateLessonProgress,
  enrollInCourse,
  getUserCourseData,
} from "@/app/lib/course-data";

const MAX_USERNAME_LENGTH = 64;

// Per-user data: never cache.
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: { courseId: string } },
) {
  const username = new URL(request.url).searchParams.get("username")?.trim();

  if (!username || username.length > MAX_USERNAME_LENGTH) {
    return NextResponse.json(
      { error: "Valid username required" },
      { status: 400 },
    );
  }

  const data = await getUserCourseData(username);
  return NextResponse.json({
    progress: data?.courses[params.courseId] ?? null,
    totalPoints: data?.totalPoints ?? 0,
  });
}

export async function POST(
  request: Request,
  { params }: { params: { courseId: string } },
) {
  try {
    const body = await request.json();
    const { username, moduleId, lessonId, completed, score, action } = body;

    if (!username) {
      return NextResponse.json({ error: "Username required" }, { status: 400 });
    }

    // Handle enrollment
    if (action === "enroll") {
      const progress = await enrollInCourse(username, params.courseId);
      return NextResponse.json({ success: true, progress });
    }

    // Handle lesson progress update
    if (!moduleId || !lessonId) {
      return NextResponse.json(
        { error: "moduleId and lessonId required" },
        { status: 400 },
      );
    }

    const success = await updateLessonProgress(
      username,
      params.courseId,
      moduleId,
      lessonId,
      completed ?? true,
      score,
    );

    if (!success) {
      return NextResponse.json(
        { error: "Failed to update progress" },
        { status: 500 },
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error updating progress:", error);
    return NextResponse.json(
      { error: "Failed to update progress" },
      { status: 500 },
    );
  }
}
