"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

/** Keeps the place, and brings what belongs there when you come close. */
export function Near({
  high,
  children,
}: {
  /** About how high it will be. */
  high: number;
  children: () => ReactNode;
}) {
  const [near, setNear] = useState(false);
  const place = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (near) return;
    const eye = new IntersectionObserver(
      (all) => all.some((e) => e.isIntersecting) && setNear(true),
      { rootMargin: "500px" },
    );
    eye.observe(place.current!);
    return () => eye.disconnect();
  }, [near]);
  return (
    <div ref={place} style={{ minHeight: high }}>
      {near && children()}
    </div>
  );
}
