import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_CONFIG, freshen } from "../app/store/config";

test("a chat from 2023 wakes up with a model that exists, and remembers more", () => {
  const old = {
    ...DEFAULT_CONFIG.modelConfig,
    model: "gpt-3.5-turbo" as never,
    providerName: "OpenAI" as never,
    historyMessageCount: 4,
  };
  freshen(old);
  assert.equal(old.model, DEFAULT_CONFIG.modelConfig.model);
  assert.equal(old.providerName, DEFAULT_CONFIG.modelConfig.providerName);
  assert.ok(old.historyMessageCount > 10);
  // What somebody chose on purpose stays.
  const mine = { ...old, model: "gpt-4o" as never, historyMessageCount: 7 };
  freshen(mine);
  assert.equal(mine.model, "gpt-4o");
  assert.equal(mine.historyMessageCount, 7);
});
