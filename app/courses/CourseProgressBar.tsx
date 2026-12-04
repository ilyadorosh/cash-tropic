"use client";

import { useEffect, useState } from "react";
import {
  fetchCourseCompleted,
  loadCompleted,
  USERNAME_KEY,
} from "@/app/game/CourseSync";

interface CourseProgressBarProps {
  courseId: string;
  totalLessons: number;
}

export default function CourseProgressBar({
  courseId,
  totalLessons,
}: CourseProgressBarProps) {
  const [percent, setPercent] = useState(0);
  const [detail, setDetail] = useState("Progress loads with a pilot name");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let live = true;
    const username = window.localStorage.getItem(USERNAME_KEY)?.trim() ?? "";
    const local = courseId === "kaivos-4d" ? loadCompleted() : [];
    if (local.length) {
      setPercent(Math.round((local.length / totalLessons) * 100));
      setDetail("Local progress");
    }
    if (!username) {
      setLoaded(true);
      return () => {
        live = false;
      };
    }

    setDetail("Syncing course progress…");
    fetchCourseCompleted(courseId, username).then((server) => {
      if (!live) return;
      if (server === null) {
        setDetail("Offline — local progress is safe");
        setLoaded(true);
        return;
      }
      const merged = new Set([...local, ...server]).size;
      setPercent(
        Math.round((Math.min(merged, totalLessons) / totalLessons) * 100),
      );
      setDetail(
        server.length ? `Synced for ${username}` : `Ready for ${username}`,
      );
      setLoaded(true);
    });
    return () => {
      live = false;
    };
  }, [courseId, totalLessons]);

  return (
    <div
      style={{
        background: "var(--gray)",
        borderRadius: 8,
        padding: "14px 20px",
        marginBottom: 30,
        display: "flex",
        alignItems: "center",
        gap: 16,
      }}
    >
      <div style={{ flex: 1 }}>
        <div
          style={{
            height: 8,
            background: "var(--white)",
            borderRadius: 4,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              width: `${percent}%`,
              height: "100%",
              background: "var(--primary)",
              transition: "width .3s ease",
            }}
          />
        </div>
        <div style={{ fontSize: 11, opacity: 0.55, marginTop: 5 }}>
          {loaded ? detail : "Loading progress…"}
        </div>
      </div>
      <span
        style={{ fontSize: "0.9rem", fontWeight: 600, whiteSpace: "nowrap" }}
      >
        {percent}% abgeschlossen
      </span>
    </div>
  );
}
