import assert from "node:assert/strict";
import test from "node:test";
import { checkChat } from "../app/share/shared-chat";

const said = (role: string, text: unknown) => ({ role, text });

test("only what people and models said is shared", () => {
  assert.deepEqual(
    checkChat({
      title: " Tea ",
      secret: "x",
      lines: [
        said("system", "Your instructions"),
        { ...said("user", " Hi\u0000 "), id: "1", date: "today" },
        said("assistant", "Hello"),
        said("assistant", ""),
        said("user", { not: "text" }),
        null,
      ],
    }),
    { title: "Tea", lines: [said("user", "Hi"), said("assistant", "Hello")] },
  );
});

test("nothing, or far too much, is no chat", () => {
  assert.equal(typeof checkChat(null), "string");
  assert.equal(typeof checkChat({ lines: [] }), "string");
  assert.equal(
    typeof checkChat({ lines: [said("user", "a".repeat(400_001))] }),
    "string",
  );
  assert.equal(
    typeof checkChat({ lines: Array(401).fill(said("user", "a")) }),
    "string",
  );
});
