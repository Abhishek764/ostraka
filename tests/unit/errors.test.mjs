import assert from "node:assert/strict";
import { test } from "node:test";
import { describeError } from "../../Utils/errors.js";

test("recognises a request declined in the wallet", () => {
  assert.match(describeError({ code: 4001 }, "x"), /declined/);
  assert.match(describeError({ code: "ACTION_REJECTED" }, "x"), /declined/);
});

test("translates a revert reason nested inside the provider error", () => {
  const error = { error: { data: { message: "reverted with reason string 'These User are already friends'" } } };
  assert.equal(describeError(error, "x"), "You are already friends with this person.");
});

test("explains a wallet with no gas money", () => {
  assert.match(describeError({ message: "insufficient funds for gas * price" }, "x"), /enough ETH/);
});

test("falls back when the cause is unknown", () => {
  assert.equal(describeError({ message: "socket hang up" }, "Try again."), "Try again.");
  assert.equal(describeError(undefined, "Try again."), "Try again.");
});
