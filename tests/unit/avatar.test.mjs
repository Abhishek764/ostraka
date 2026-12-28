import assert from "node:assert/strict";
import { test } from "node:test";
import { DESIGNS, NO_AVATAR, designToBytes, readAvatar } from "../../Utils/avatar.js";

test("reads back every design it writes", () => {
  DESIGNS.forEach((design, index) => assert.equal(readAvatar(designToBytes(index)).design, design));
});

test("treats a design it does not know as no avatar", () => {
  assert.equal(readAvatar("0xff").design, undefined);
});

test("recognises pictures by their first bytes", () => {
  assert.equal(readAvatar("0xffd8ffe0").src, "data:image/jpeg;base64,/9j/4A==");
  assert.match(readAvatar("0x5249464610000000574542505650").src, /^data:image\/webp;base64,/);
  assert.match(readAvatar("0x89504e470d0a1a0a00").src, /^data:image\/png;base64,/);
});

test("draws nothing for empty bytes, a missing profile or another file type", () => {
  const svg = `0x${Buffer.from("<svg onload=alert(1)>").toString("hex")}`;
  assert.deepEqual([NO_AVATAR, undefined, svg].map((bytes) => readAvatar(bytes)), [{}, {}, {}]);
});
