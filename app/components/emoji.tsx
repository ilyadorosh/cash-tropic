import type { EmojiStyle, Theme as EmojiTheme } from "emoji-picker-react";
import dynamic from "next/dynamic";

import { ModelType } from "../store";

import BotIcon from "../icons/bot.svg";
import BlackBotIcon from "../icons/black-bot.svg";

// All emojis with their names weigh a lot, so they come when you pick one.
const EmojiPicker = dynamic(() => import("emoji-picker-react"), {
  ssr: false,
  loading: () => null,
});

/** The emoji itself, out of its number: "1f469-200d-2695-fe0f". */
export function emojiOf(unified: string) {
  const points = unified.split("-").map((h) => parseInt(h, 16));
  return points.every((p) => p > 0 && p <= 0x10ffff)
    ? String.fromCodePoint(...points)
    : "🙂";
}

export function AvatarPicker(props: {
  onEmojiClick: (emojiId: string) => void;
}) {
  return (
    <EmojiPicker
      width={"100%"}
      // The ones your device already has. Nothing to wait for, and nobody
      // else learns that you are here.
      emojiStyle={"native" as EmojiStyle}
      theme={"auto" as EmojiTheme}
      onEmojiClick={(e) => {
        props.onEmojiClick(e.unified);
      }}
    />
  );
}

export function Avatar(props: { model?: ModelType; avatar?: string }) {
  if (props.model) {
    return (
      <div className="no-dark">
        {props.model?.startsWith("gpt-4") ? (
          <BlackBotIcon className="user-avatar" />
        ) : (
          <BotIcon className="user-avatar" />
        )}
      </div>
    );
  }

  return (
    <div className="user-avatar">
      {props.avatar && <EmojiAvatar avatar={props.avatar} />}
    </div>
  );
}

export function EmojiAvatar(props: { avatar: string; size?: number }) {
  const size = props.size ?? 18;
  return (
    <span
      aria-hidden="true"
      style={{
        fontSize: size,
        lineHeight: 1,
        fontFamily:
          '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif',
      }}
    >
      {emojiOf(props.avatar)}
    </span>
  );
}
