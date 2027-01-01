import assert from "node:assert/strict";
import test from "node:test";
import { readChats, sign } from "../app/earth/chats";

test("a title becomes one sign", () => {
  const all: Record<string, string> = {
    "A soup for eight people": "🥣",
    "Why is the sky dark at night?": "🌌",
    "German articles": "🇩🇪",
    "Chords that sound like rain": "🎸",
    "Kicked rotor": "🌀",
    "Was wächst im Garten?": "🌱",
    "Перевод письма": "🗣️",
    // Words that only begin like one of them.
    "Start here": "S",
    "General knowledge": "G",
    "Ready or not": "R",
    "Was war das?": "W",
    "🐙 and friends": "🐙",
    "42": "💬",
  };
  for (const [title, want] of Object.entries(all))
    assert.equal(sign(title), want, title);
});

const kept = (sessions: unknown[]) => JSON.stringify({ state: { sessions } });
const say = (...content: unknown[]) => content.map((c) => ({ content: c }));

test("the newest is first, and empty ones stay out", () => {
  const list = readChats(
    kept([
      { id: "a", topic: "Older", lastUpdate: 1, messages: say("hi", "Hello") },
      { id: "b", topic: "Empty", lastUpdate: 9, messages: [] },
      {
        id: "c",
        topic: "Newer",
        lastUpdate: 5,
        messages: say("x", "**Yes.**"),
      },
    ]),
  );
  assert.deepEqual(
    list.map((c) => c.id),
    ["c", "a"],
  );
  assert.equal(list[0].last, "Yes.");
});

test("without a name it is called after what you said first", () => {
  const [one, two] = readChats(
    kept([
      {
        id: "a",
        topic: "New Conversation",
        messages: say("How do beans grow?", "Slowly"),
      },
      // A picture comes as a list, and not as words.
      { id: "b", topic: "", messages: say([{ type: "image_url" }]) },
    ]),
  );
  assert.equal(one.name, "How do beans grow?");
  assert.equal(two.name, "Chat");
});

test("whatever is in there, it never breaks the city", () => {
  for (const bad of [null, "", "{", "[]", "{}", '{"state":{}}', "null"])
    assert.deepEqual(readChats(bad), []);
  assert.deepEqual(readChats(kept([null, 3, {}])), []);
});

test("long words stay short", () => {
  const long = "word ".repeat(40);
  const [c] = readChats(kept([{ id: 1, topic: long, messages: say(long) }]));
  assert.ok(c.name.length <= 42 && c.last.length <= 56);
});
