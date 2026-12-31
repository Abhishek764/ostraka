// Reads the width and height a picture file claims, without decoding it.
// Each function takes a DataView and gives [width, height], or null for a damaged file.

const orNull = (read) => (view) => {
  try {
    return read(view);
  } catch (error) {
    if (error instanceof RangeError) return null; // The file ends too early.
    throw error;
  }
};

const textAt = (view, at) => String.fromCharCode(...[0, 1, 2, 3].map((offset) => view.getUint8(at + offset)));

export const pngSize = orNull((view) =>
  textAt(view, 12) === "IHDR" ? [view.getUint32(16), view.getUint32(20)] : null
);

const uint24 = (view, at) => view.getUint16(at, true) + view.getUint8(at + 2) * 0x10000;
const LOW_14_BITS = 0x3fff;

export const webpSize = orNull((view) => {
  switch (textAt(view, 12)) {
    case "VP8X":
      return [uint24(view, 24) + 1, uint24(view, 27) + 1];
    case "VP8L": {
      const packed = view.getUint32(21, true);
      return [(packed & LOW_14_BITS) + 1, ((packed >>> 14) & LOW_14_BITS) + 1];
    }
    case "VP8 ":
      return [view.getUint16(26, true) & LOW_14_BITS, view.getUint16(28, true) & LOW_14_BITS];
    default:
      return null;
  }
});

// C4, C8 and CC sit in the same range but hold something else.
const isFrameHeader = (marker) => marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
const START_OF_SCAN = 0xda;

export const jpegSize = orNull((view) => {
  let at = 2;
  for (;;) {
    if (view.getUint8(at) !== 0xff) return null;
    const marker = view.getUint8(at + 1);
    if (marker === 0xff) at += 1; // Padding before a marker.
    else if (isFrameHeader(marker)) return [view.getUint16(at + 7), view.getUint16(at + 5)];
    else if (marker === START_OF_SCAN) return null;
    else at += 2 + view.getUint16(at + 2);
  }
});
