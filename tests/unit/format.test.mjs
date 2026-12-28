import assert from "node:assert/strict";
import { test } from "node:test";
import {
  clockTime, conversationToText, countUnread, dayLabel, groupByDay, listTime,
  matchesQuery, sameAddress, shortAddress, toMessage,
} from "../../Utils/format.js";

const ME = "0xAAAA000000000000000000000000000000000001";
const FRIEND = "0xBBBB000000000000000000000000000000000002";
const at = (day, hour) => new Date(2026, 4, day, hour).getTime();
const from = (sender, sentAt = at(3, 9), text = "hi") => ({ sender, sentAt, text });

test("shortens an address to its two ends", () => {
  assert.equal(shortAddress(ME), "0xAAAA…0001");
});

test("compares addresses without regard to checksum case", () => {
  assert.equal(sameAddress(ME, ME.toLowerCase()), true);
  assert.equal(sameAddress(ME, FRIEND), false);
  assert.equal(sameAddress(undefined, undefined), false);
});

test("reads block timestamps as seconds", () => {
  assert.deepEqual(toMessage({ sender: ME, timestamp: 1_700_000_000, msg: "hi" }), {
    sender: ME, text: "hi", sentAt: 1_700_000_000_000,
  });
});

test("names today and yesterday, across a month boundary", () => {
  const now = new Date(2026, 4, 1, 8).getTime();
  assert.equal(dayLabel(new Date(2026, 4, 1, 1).getTime(), now), "Today");
  assert.equal(dayLabel(new Date(2026, 3, 30, 23).getTime(), now), "Yesterday");
  assert.match(dayLabel(new Date(2025, 0, 2).getTime(), now), /2025/);
});

test("lists today by the clock and older messages by the day", () => {
  assert.equal(listTime(at(3, 9), at(3, 12)), clockTime(at(3, 9)));
  assert.equal(listTime(at(2, 9), at(3, 12)), "Yesterday");
});

test("groups consecutive messages by calendar day", () => {
  const groups = groupByDay([from(ME, at(3, 9)), from(FRIEND, at(3, 22)), from(ME, at(4, 1))]);
  assert.deepEqual(groups.map((group) => group.messages.length), [2, 1]);
});

test("matches any field, ignoring case and outer spaces", () => {
  assert.equal(matchesQuery(" aNa ", "Ana", ME), true);
  assert.equal(matchesQuery("0xaaaa", "Ana", ME), true);
  assert.equal(matchesQuery("zed", "Ana", ME), false);
  assert.equal(matchesQuery("", "Ana"), true);
});

test("counts only messages newer than the last visit and the last reply", () => {
  const messages = [from(FRIEND), from(ME), from(FRIEND), from(FRIEND)];
  assert.equal(countUnread(messages, FRIEND), 2);
  assert.equal(countUnread(messages, FRIEND, 3), 1);
  assert.equal(countUnread(messages, FRIEND, 4), 0);
  assert.equal(countUnread([], FRIEND), 0);
});

test("ignores a visit count saved before the chain was reset", () => {
  assert.equal(countUnread([from(FRIEND)], FRIEND, 9), 1);
});

test("exports a conversation as one line per message", () => {
  const text = conversationToText([from(ME, 0, "Lunch?"), from(FRIEND, 1000, "Yes")], (a) => (a === ME ? "Ana" : "Ben"));
  assert.equal(text, "[1970-01-01T00:00:00.000Z] Ana: Lunch?\n[1970-01-01T00:00:01.000Z] Ben: Yes");
});
