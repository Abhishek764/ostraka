import assert from "node:assert/strict";
import { test } from "node:test";
import { OUTBOX, STATUS, chatReducer, initialState } from "../../Context/chatReducer.js";

const run = (...actions) => actions.reduce(chatReducer, initialState);
const queued = { type: "outbox/add", friend: "0xB", message: { id: "1", text: "hi", stage: OUTBOX.SIGNING } };

test("leaving a session drops the previous account's data", () => {
  const state = run(
    { type: "session", session: { account: "0xA", profiles: { "0xA": { bio: "Potter" } }, friends: [{ name: "Ben" }] } },
    { type: "status", status: STATUS.WRONG_NETWORK, account: "0xC" }
  );
  assert.deepEqual(state, { ...initialState, status: STATUS.WRONG_NETWORK, account: "0xC" });
});

test("ignores a late response that is missing newer messages", () => {
  const state = run(
    { type: "conversation", friend: "0xB", messages: ["one", "two"] },
    { type: "conversation", friend: "0xB", messages: ["one"] }
  );
  assert.deepEqual(state.conversations["0xB"], ["one", "two"]);
});

test("refreshing friends keeps conversations already on screen", () => {
  const state = run(
    { type: "conversation", friend: "0xB", messages: ["one", "two"] },
    { type: "friends", friends: ["b", "c"], conversations: { "0xB": ["one"], "0xC": [] } }
  );
  assert.deepEqual(state.conversations, { "0xB": ["one", "two"], "0xC": [] });
});

test("updating one profile keeps the others", () => {
  const state = run(
    { type: "profiles", profiles: { "0xA": { bio: "a" }, "0xB": { bio: "b" } } },
    { type: "profiles", profiles: { "0xB": { bio: "new" } } }
  );
  assert.deepEqual(state.profiles, { "0xA": { bio: "a" }, "0xB": { bio: "new" } });
});

test("moves an outgoing message through its stages and out", () => {
  const failed = run(queued, { type: "outbox/update", friend: "0xB", id: "1", changes: { stage: OUTBOX.FAILED } });
  assert.equal(failed.outbox["0xB"][0].stage, OUTBOX.FAILED);
  assert.equal(failed.outbox["0xB"][0].text, "hi");
  assert.deepEqual(chatReducer(failed, { type: "outbox/remove", friend: "0xB", id: "1" }).outbox["0xB"], []);
});

test("rejects an unknown action", () => {
  assert.throws(() => run({ type: "typo" }), /Unknown chat action/);
});
