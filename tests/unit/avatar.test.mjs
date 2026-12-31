import assert from "node:assert/strict";
import { test } from "node:test";
import { DESIGNS, NO_AVATAR, designToBytes, readAvatar } from "../../Utils/avatar.js";

test("reads back every design it writes", () => {
  DESIGNS.forEach((design, index) => assert.equal(readAvatar(designToBytes(index)).design, design));
});

test("treats a design it does not know as no avatar", () => {
  assert.equal(readAvatar("0xff").design, undefined);
});

const hex = (...parts) => `0x${Buffer.concat(parts.map((part) => Buffer.from(part))).toString("hex")}`;
const big16 = (value) => [value >> 8, value & 0xff];
const little16 = (value) => [value & 0xff, value >> 8];

// The start of a file of each kind, up to where it says how big the picture is.
const png = (width, height) =>
  hex([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13], "IHDR", [0, 0], big16(width), [0, 0], big16(height));
const jpeg = (width, height) =>
  hex([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2, 0xff, 0xff, 0xc4, 0, 3, 0, 0xff, 0xc2, 0, 17, 8], big16(height), big16(width));
const webp = (kind, body) => hex("RIFF", [0, 0, 0, 0], "WEBP", kind, [0, 0, 0, 0], body);
const webpLossy = (width, height) => webp("VP8 ", [0, 0, 0, 0x9d, 1, 0x2a, ...little16(width), ...little16(height)]);
const webpExtended = (width, height) =>
  webp("VP8X", [0, 0, 0, 0, ...little16(width - 1), 0, ...little16(height - 1), 0]);
const webpLossless = (width, height) => {
  const packed = Buffer.alloc(4);
  packed.writeUInt32LE((width - 1) + (height - 1) * 2 ** 14);
  return webp("VP8L", [0x2f, ...packed]);
};
const KINDS = { png, jpeg, webp: webpLossy, "webp (extended)": webpExtended, "webp (lossless)": webpLossless };

for (const [kind, make] of Object.entries(KINDS)) {
  test(`shows a ${kind} picture of a normal size`, () => {
    assert.ok(readAvatar(make(96, 96)).src.startsWith(`data:image/${kind.split(" ")[0]};base64,`));
    assert.ok(readAvatar(make(1024, 1)).src);
  });

  test(`refuses a small ${kind} file that claims to be a huge picture`, () => {
    assert.deepEqual(readAvatar(make(1025, 96)), {});
    assert.deepEqual(readAvatar(make(96, 16000)), {});
  });
}

test("refuses a picture that ends before it says how big it is", () => {
  for (const bytes of ["0xffd8ffe0", "0x5249464610000000574542505650", "0x89504e470d0a1a0a00"])
    assert.deepEqual(readAvatar(bytes), {});
});

test("draws nothing for empty bytes, a missing profile or another file type", () => {
  const svg = `0x${Buffer.from("<svg onload=alert(1)>").toString("hex")}`;
  assert.deepEqual([NO_AVATAR, undefined, svg].map((bytes) => readAvatar(bytes)), [{}, {}, {}]);
});
