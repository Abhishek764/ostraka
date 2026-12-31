import assert from "node:assert/strict";
import { test } from "node:test";
import { readPages } from "../../Utils/pages.js";

const read = async (total, size) => {
  const calls = [];
  const all = Array.from({ length: total }, (_, index) => index);
  const items = await readPages(async (start, count) => {
    calls.push([start, count]);
    return all.slice(start, start + count);
  }, size);
  return { items, calls, all };
};

test("joins every page in order", async () => {
  const { items, calls, all } = await read(5, 2);
  assert.deepEqual(items, all);
  assert.deepEqual(calls, [[0, 2], [2, 2], [4, 2]]);
});

test("stops when the last page is exactly full, and on an empty list", async () => {
  assert.deepEqual((await read(4, 2)).calls, [[0, 2], [2, 2], [4, 2]]);
  assert.deepEqual((await read(0, 2)).calls, [[0, 2]]);
});

test("passes a failed page on", async () => {
  await assert.rejects(readPages(async () => { throw new Error("offline"); }, 2), /offline/);
});
