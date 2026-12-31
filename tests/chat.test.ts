import assert from "node:assert/strict";
import test from "node:test";
import { findExchange } from "../app/components/chat/find-exchange";

const hello = { id: "0", role: "assistant" };
const q1 = { id: "1", role: "user" };
const a1 = { id: "2", role: "assistant" };
const q2 = { id: "3", role: "user" };
const chat = [hello, q1, a1, q2];

test("an answer finds the question before it", () => {
  assert.deepEqual(findExchange(chat, a1), { question: q1, answer: a1 });
});

test("a question finds the answer after it", () => {
  assert.deepEqual(findExchange(chat, q1), { question: q1, answer: a1 });
});

test("a question nobody answered can still be asked again", () => {
  assert.deepEqual(findExchange(chat, q2), { question: q2, answer: undefined });
});

test("words nobody asked for have no question", () => {
  assert.equal(findExchange(chat, hello).question, undefined);
  assert.deepEqual(findExchange(chat, { id: "gone", role: "user" }), {});
});
