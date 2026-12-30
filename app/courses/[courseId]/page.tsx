import Link from "next/link";
import { getCourseById } from "@/app/lib/course-data";
import { GameContent, TextContent, QuizContent } from "@/app/lib/course-types";
import styles from "@/app/components/chat.module.scss";
import ChatGptIcon from "@/app/icons/InferiorAI.svg";
import CourseProgressBar from "../CourseProgressBar";
import NeuralNetworkLab from "../neural-network-lab";

// Lesson Type Icons
const lessonTypeIcons: Record<string, string> = {
  video: "🎬",
  text: "📖",
  quiz: "❓",
  challenge: "🎯",
  playground: "🎮",
  game: "🕹️",
};

const lessonTypeLabels: Record<string, string> = {
  video: "Video",
  text: "Lesson",
  quiz: "Quiz",
  challenge: "Challenge",
  playground: "Playground",
  game: "Level",
};

function TextLessonContent({ content }: { content: TextContent }) {
  return (
    <div
      style={{
        fontSize: "1rem",
        lineHeight: 1.8,
        whiteSpace: "pre-wrap",
      }}
      dangerouslySetInnerHTML={{
        __html: content.text
          .replace(
            /^### (.+)$/gm,
            '<h3 style="margin: 24px 0 12px; font-size: 1.1rem;">$1</h3>',
          )
          .replace(
            /^## (.+)$/gm,
            '<h2 style="margin: 32px 0 16px; font-size: 1.3rem;">$1</h2>',
          )
          .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
          .replace(
            /`([^`]+)`/g,
            '<code style="background: var(--gray); padding: 2px 6px; border-radius: 4px; font-size: 0.9em;">$1</code>',
          )
          .replace(
            /```(\w+)?\n([\s\S]*?)```/g,
            '<pre style="background: var(--gray); padding: 16px; border-radius: 8px; overflow-x: auto; margin: 16px 0;"><code>$2</code></pre>',
          )
          .replace(/\n- /g, "\n• ")
          .replace(/✅/g, '<span style="color: #4CAF50;">✅</span>')
          .replace(/❌/g, '<span style="color: #f44336;">❌</span>'),
      }}
    />
  );
}

function QuizLessonContent({
  content,
  lessonId,
}: {
  content: QuizContent;
  lessonId: string;
}) {
  return (
    <div>
      <p style={{ marginBottom: "24px", opacity: 0.7 }}>
        Test your intuition with {content.questions.length} questions:
      </p>
      {content.questions.map((q, idx) => (
        <div
          key={idx}
          style={{
            background: "var(--gray)",
            padding: "20px",
            borderRadius: "12px",
            marginBottom: "16px",
          }}
        >
          <p style={{ fontWeight: "600", marginBottom: "16px" }}>
            {idx + 1}. {q.question}
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {q.options.map((option, optIdx) => (
              <label
                key={optIdx}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "12px",
                  padding: "12px 16px",
                  background: "var(--white)",
                  borderRadius: "8px",
                  cursor: "pointer",
                  transition: "background 0.2s",
                }}
              >
                <input
                  type="radio"
                  name={`quiz-${lessonId}-${idx}`}
                  style={{ width: "18px", height: "18px" }}
                />
                <span>{option}</span>
              </label>
            ))}
          </div>
          <details style={{ marginTop: "16px" }}>
            <summary style={{ cursor: "pointer", color: "var(--primary)" }}>
              💡 show the answer
            </summary>
            <div
              style={{
                marginTop: "12px",
                padding: "12px",
                background: "rgba(76, 175, 80, 0.1)",
                borderRadius: "8px",
                borderLeft: "4px solid #4CAF50",
              }}
            >
              <p style={{ margin: "0 0 8px", fontWeight: "600" }}>
                ✅ Correct answer: {q.options[q.correct]}
              </p>
              <p style={{ margin: 0, opacity: 0.8 }}>{q.explanation}</p>
            </div>
          </details>
        </div>
      ))}
    </div>
  );
}

function GameLessonContent({ content }: { content: GameContent }) {
  return (
    <div>
      <p style={{ margin: "0 0 14px", lineHeight: 1.7 }}>
        {content.description}
      </p>
      {content.objective && (
        <p style={{ margin: "0 0 8px" }}>
          <strong>Mission:</strong> {content.objective}
        </p>
      )}
      {content.unlocks && (
        <p style={{ margin: "0 0 18px", opacity: 0.72 }}>
          <strong>Neu:</strong> {content.unlocks}
        </p>
      )}
      <Link
        href={content.href}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 8,
          borderRadius: 8,
          padding: "10px 16px",
          background: "var(--primary)",
          color: "white",
          textDecoration: "none",
          fontWeight: 600,
        }}
      >
        🕹️ Level spielen →
      </Link>
    </div>
  );
}

export default async function CourseDetailPage({
  params,
}: {
  params: { courseId: string };
}) {
  const course = await getCourseById(params.courseId);

  if (!course) {
    return (
      <div className={styles.chat}>
        <div
          className={styles["chat-body"]}
          style={{ padding: "40px", textAlign: "center" }}
        >
          <h1>Course not found</h1>
          <p>The requested course does not exist.</p>
          <Link href="/courses" style={{ color: "var(--primary)" }}>
            ← Back to the course library
          </Link>
        </div>
      </div>
    );
  }

  const totalLessons = course.modules.reduce(
    (sum, m) => sum + m.lessons.length,
    0,
  );

  return (
    <div className={styles.chat}>
      <div
        className={styles["chat-body"]}
        style={{ padding: "20px", maxWidth: "1000px", margin: "0 auto" }}
      >
        {/* Header */}
        <div style={{ marginBottom: "30px" }}>
          <Link
            href="/courses"
            style={{
              color: "var(--primary)",
              textDecoration: "none",
              fontSize: "0.9rem",
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
              marginBottom: "16px",
            }}
          >
            ← Back to the course library
          </Link>

          <div
            style={{ display: "flex", alignItems: "flex-start", gap: "20px" }}
          >
            <ChatGptIcon
              style={{ width: "64px", height: "64px", flexShrink: 0 }}
            />
            <div>
              <h1
                style={{
                  margin: "0 0 8px",
                  fontSize: "1.8rem",
                  lineHeight: 1.2,
                }}
              >
                {course.title}
              </h1>
              <p
                style={{ margin: "0 0 12px", opacity: 0.7, fontSize: "1.1rem" }}
              >
                {course.description}
              </p>
              <div
                style={{
                  display: "flex",
                  gap: "20px",
                  fontSize: "0.9rem",
                  opacity: 0.6,
                }}
              >
                <span>👤 {course.author}</span>
                <span>⏱️ {course.estimatedHours} hours</span>
                <span>📖 {course.modules.length} modules</span>
                <span>📝 {totalLessons} lessons</span>
              </div>
            </div>
          </div>
        </div>

        {course.id === "ai-llm-workshop" && <NeuralNetworkLab />}

        <CourseProgressBar courseId={course.id} totalLessons={totalLessons} />

        {/* Modules */}
        {course.modules.map((module, moduleIdx) => (
          <div key={module.id} style={{ marginBottom: "32px" }}>
            <div
              style={{
                background: "var(--white)",
                borderRadius: "12px",
                border: "var(--border-in-light)",
                overflow: "hidden",
              }}
            >
              {/* Module Header */}
              <div
                style={{
                  padding: "20px 24px",
                  borderBottom: "var(--border-in-light)",
                  background:
                    "linear-gradient(135deg, var(--primary) 0%, var(--second) 100%)",
                  color: "white",
                }}
              >
                <h2 style={{ margin: 0, fontSize: "1.2rem" }}>
                  Module {moduleIdx + 1}: {module.title}
                </h2>
                <p
                  style={{
                    margin: "8px 0 0",
                    opacity: 0.9,
                    fontSize: "0.9rem",
                  }}
                >
                  {module.description}
                </p>
              </div>

              {/* Lessons */}
              <div>
                {module.lessons.map((lesson, lessonIdx) => (
                  <details
                    key={lesson.id}
                    style={{
                      borderBottom:
                        lessonIdx < module.lessons.length - 1
                          ? "var(--border-in-light)"
                          : "none",
                    }}
                  >
                    <summary
                      style={{
                        padding: "16px 24px",
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: "12px",
                        userSelect: "none",
                        listStyle: "none",
                      }}
                    >
                      <span
                        style={{
                          width: "32px",
                          height: "32px",
                          borderRadius: "50%",
                          background: "var(--gray)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: "1rem",
                        }}
                      >
                        {lessonTypeIcons[lesson.type] || "📄"}
                      </span>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: "500" }}>{lesson.title}</div>
                        <div style={{ fontSize: "0.8rem", opacity: 0.6 }}>
                          {lessonTypeLabels[lesson.type] || lesson.type}
                        </div>
                      </div>
                      <span
                        style={{
                          fontSize: "1.2rem",
                          transition: "transform 0.2s",
                        }}
                      >
                        ▶
                      </span>
                    </summary>

                    <div
                      style={{
                        padding: "20px 24px",
                        background: "var(--gray)",
                        borderTop: "var(--border-in-light)",
                      }}
                    >
                      {lesson.type === "text" && (
                        <TextLessonContent
                          content={lesson.content as TextContent}
                        />
                      )}
                      {lesson.type === "quiz" && (
                        <QuizLessonContent
                          content={lesson.content as QuizContent}
                          lessonId={lesson.id}
                        />
                      )}
                      {lesson.type === "game" && (
                        <GameLessonContent
                          content={lesson.content as GameContent}
                        />
                      )}
                      {(lesson.type === "challenge" ||
                        lesson.type === "playground") && (
                        <div>
                          <p style={{ fontStyle: "italic", opacity: 0.7 }}>
                            🎯 Interactive {lessonTypeLabels[lesson.type]} — use
                            the live lab above to complete the experiment.
                          </p>
                          <pre
                            style={{
                              background: "var(--white)",
                              padding: "16px",
                              borderRadius: "8px",
                              overflow: "auto",
                              fontSize: "0.85rem",
                            }}
                          >
                            {JSON.stringify(lesson.content, null, 2)}
                          </pre>
                        </div>
                      )}
                    </div>
                  </details>
                ))}
              </div>
            </div>
          </div>
        ))}

        {/* Navigation */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            marginTop: "40px",
            padding: "20px 0",
            borderTop: "var(--border-in-light)",
          }}
        >
          <Link
            href="/courses"
            style={{
              color: "var(--primary)",
              textDecoration: "none",
            }}
          >
            ← All courses
          </Link>
          <Link
            href="/leaderboard"
            style={{
              color: "var(--primary)",
              textDecoration: "none",
            }}
          >
            🏆 Leaderboard →
          </Link>
        </div>
      </div>
    </div>
  );
}
