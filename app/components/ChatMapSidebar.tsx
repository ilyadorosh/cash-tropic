"use client";

/* Every conversation you had with the models, the newest first.
   This IS the session list (ChatList is retired). */

import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChatSession, useChatStore } from "@/app/store";
import { Path } from "@/app/constant";
import { showConfirm } from "./ui-lib";
import Locale from "../locales";
import SidebarPlaza from "./sidebar-plaza";
import { KNOWN } from "./chat-start";

type ChatId = string;
interface ChatMeta {
  id: ChatId;
  title: string;
  lastUpdate: number;
  snippet: string;
  model: string;
  count: number;
}

export default function ChatMapSidebar(): JSX.Element {
  const chatStore = useChatStore();
  const [sessions, currentSessionIndex, selectSession] = useChatStore((s) => [
    s.sessions as ChatSession[],
    s.currentSessionIndex,
    s.selectSession,
  ]);

  const navigate = useNavigate();

  // The store changes its sessions in place, so watch what is shown of them.
  const pulse = (sessions ?? [])
    .map(
      (s) =>
        `${s.id} ${s.topic} ${s.lastUpdate} ${s.messages?.length} ${s.mask?.modelConfig?.model}`,
    )
    .join();
  const chats = useMemo<ChatMeta[]>(() => {
    return (sessions ?? []).map((s: ChatSession, idx) => {
      const messages = Array.isArray(s.messages) ? s.messages : [];
      const firstUser = messages.find((m) => m?.role === "user" && m.content);
      const lastMsg = messages[messages.length - 1];
      const lastUpdate = Number(s.lastUpdate ?? lastMsg?.date);
      const title =
        s.topic ||
        s.mask?.name ||
        (firstUser?.content ? String(firstUser.content).slice(0, 80) : "") ||
        "Untitled";
      const snippet =
        (lastMsg?.content && String(lastMsg.content)) ||
        (firstUser?.content && String(firstUser.content)) ||
        "";
      return {
        id: String(s.id ?? idx),
        title,
        lastUpdate,
        snippet,
        model: s.mask?.modelConfig?.model ?? "",
        count: messages.length,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessions, pulse]);

  const idToIndex = useMemo(() => {
    const map = new Map<string, number>();
    sessions?.forEach((s, i) => map.set(String(s.id ?? i), i));
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessions, pulse]);

  const activeId = useMemo(
    () => String(sessions?.[currentSessionIndex]?.id ?? currentSessionIndex),
    [sessions, currentSessionIndex],
  );

  const [hoverId, setHoverId] = useState<ChatId | null>(null);

  const newest = useMemo(
    () => chats.slice().sort((a, b) => b.lastUpdate - a.lastUpdate),
    [chats],
  );

  const truncate = (text: string, max = 64) => {
    if (!text) return "";
    const one = text.replace(/\s+/g, " ").trim();
    return one.length <= max ? one : one.slice(0, max - 1).trim() + "…";
  };

  const onDelete = async (e: React.MouseEvent, id: ChatId) => {
    e.stopPropagation();
    const idx = idToIndex.get(id);
    if (idx == null) return;
    if (await showConfirm(Locale.Home.DeleteChat)) {
      chatStore.deleteSession(idx);
    }
  };

  // ---------- styles (theme-aware via NextChat CSS vars) ----------
  const containerStyle: React.CSSProperties = {
    width: "100%",
    padding: "4px 2px",
    boxSizing: "border-box",
    display: "flex",
    flexDirection: "column",
    gap: 8,
    minHeight: 0,
    flex: 1,
    color: "var(--black)",
  };
  return (
    <aside aria-label="Your chats" style={containerStyle}>
      <div
        style={{ overflowY: "auto", flex: 1, paddingRight: 2, minHeight: 130 }}
      >
        {newest.length === 0 ? (
          <div style={{ opacity: 0.6, padding: 12, fontSize: 13 }}>
            No chats yet — start a new conversation.
          </div>
        ) : (
          newest.map((c) => {
            const idx = idToIndex.get(c.id);
            const isHover = hoverId === c.id;
            const isActive = activeId === c.id;
            return (
              <div
                key={c.id}
                role="button"
                tabIndex={0}
                onClick={() => {
                  if (idx == null) return;
                  selectSession(idx);
                  navigate(Path.Chat);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    (e.currentTarget as HTMLDivElement).click();
                  }
                }}
                onMouseEnter={() => setHoverId(c.id)}
                onMouseLeave={() => setHoverId((h) => (h === c.id ? null : h))}
                style={{
                  padding: "8px 10px",
                  marginBottom: 5,
                  borderRadius: 10,
                  display: "flex",
                  flexDirection: "column",
                  gap: 3,
                  cursor: "pointer",
                  position: "relative",
                  background: isActive
                    ? "var(--white)"
                    : isHover
                      ? "var(--hover-color, rgba(128,128,128,0.08))"
                      : "transparent",
                  border: isActive
                    ? "1px solid var(--primary, #1d93ab)"
                    : "1px solid transparent",
                  boxShadow: isActive ? "var(--card-shadow)" : "none",
                }}
                aria-label={`Open chat ${c.title || "Untitled"}`}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    minWidth: 0,
                  }}
                >
                  <div
                    style={{
                      fontSize: 15,
                      fontWeight: 600,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      flex: 1,
                      minWidth: 0,
                    }}
                  >
                    {c.title || "Untitled"}
                  </div>
                  {(isHover || isActive) && (
                    <button
                      aria-label="Delete chat"
                      title="Delete chat"
                      onClick={(e) => onDelete(e, c.id)}
                      style={{
                        border: "none",
                        background: "transparent",
                        color: "inherit",
                        opacity: 0.55,
                        cursor: "pointer",
                        fontSize: 15,
                        lineHeight: 1,
                        // Room for a thumb, without making the row higher.
                        width: 44,
                        height: 40,
                        margin: "-10px -10px -10px 0",
                        padding: 0,
                        flexShrink: 0,
                      }}
                    >
                      ✕
                    </button>
                  )}
                </div>
                <div
                  style={{
                    fontSize: 13,
                    opacity: 0.75,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {truncate(c.snippet, 64)}
                </div>
                <div
                  style={{
                    display: "flex",
                    gap: 8,
                    alignItems: "center",
                    fontSize: 12,
                    opacity: 0.8,
                  }}
                >
                  {/* the model is a character, not a hidden setting */}
                  {c.model && (
                    <span
                      style={{
                        maxWidth: 140,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {KNOWN[c.model]?.name ?? c.model.split("/").pop()}
                    </span>
                  )}
                  <span>
                    {c.count === 1 ? "1 message" : `${c.count} messages`}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* the empty space below the list is the mini plaza: models and
          masks as tappable people — no menus, no clicking around */}
      <SidebarPlaza />
    </aside>
  );
}
