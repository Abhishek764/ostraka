import { ethers } from "ethers";

/** The contract refuses anything bigger. */
export const MAX_AVATAR_BYTES = 4096;
export const NO_AVATAR = "0x";

const PICTURE_SIZE = 96;
const QUALITIES = [0.75, 0.55, 0.35, 0.2];
const OUTPUT_TYPES = ["image/webp", "image/jpeg"];

// The position of a design is what the chain stores, so only ever add to the end.
export const DESIGNS = Object.freeze([
  { label: "Fish", path: "M3 12l5-5h6l4 5-4 5H8zM18 12l3.5-4v8zM8.5 11v1" },
  { label: "Boat", path: "M2.5 15h19l-3.5 5H6zM11 15V3l7.5 9H11" },
  { label: "Sun", path: "M9.5 8h5l2 4-2 4h-5l-2-4zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" },
  { label: "Jar", path: "M8.5 3h7M10 3v5l-4 3 3.5 8h5L18 11l-4-3V3M8.5 21h7M10 5H5.5L6 11M14 5h4.5L18 11" },
  { label: "Waves", path: "M2 10l4-5 4 5 4-5 4 5 4-5M2 19l4-5 4 5 4-5 4 5 4-5" },
  { label: "Bird", path: "M2.5 9L7 6l3 3 5 1 6.5-3L18 14l-6 3-6-4-.5-4M11 17v4M14 16v5" },
  { label: "Leaf", path: "M20 4l-1 9-6 5H6v-7l5-6zM3 21L15 9M10 14V9M10 14h5" },
  { label: "Star", path: "M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z" },
]);

export const designToBytes = (index) => ethers.utils.hexlify([index]);

const SIGNATURES = [
  ["image/webp", /^0x52494646.{8}57454250/],
  ["image/jpeg", /^0xffd8ff/],
  ["image/png", /^0x89504e470d0a1a0a/],
];

/**
 * Turns stored bytes into something to draw. Anyone can store anything, so bytes that
 * are not a known design or picture count as no avatar.
 */
export const readAvatar = (bytes = NO_AVATAR) => {
  if (bytes.length === 4) return { design: DESIGNS[parseInt(bytes, 16)] };
  const picture = SIGNATURES.find(([, signature]) => signature.test(bytes));
  return picture ? { src: `data:${picture[0]};base64,${ethers.utils.base64.encode(bytes)}` } : {};
};

const drawSquare = (image) => {
  const side = Math.min(image.width, image.height);
  const canvas = Object.assign(document.createElement("canvas"), { width: PICTURE_SIZE, height: PICTURE_SIZE });
  const context = canvas.getContext("2d");
  context.fillStyle = "white";
  context.fillRect(0, 0, PICTURE_SIZE, PICTURE_SIZE);
  context.imageSmoothingQuality = "high";
  context.drawImage(
    image,
    (image.width - side) / 2, (image.height - side) / 2, side, side,
    0, 0, PICTURE_SIZE, PICTURE_SIZE
  );
  return canvas;
};

/** Crops and shrinks a picture until the contract accepts it. Redrawing also drops its location data. */
export const pictureToBytes = async (file) => {
  let image;
  try {
    image = await createImageBitmap(file);
  } catch (error) {
    console.error(error);
    throw new Error("This browser cannot open that file. Try a JPEG or PNG picture.");
  }

  const canvas = drawSquare(image);
  image.close();
  for (const type of OUTPUT_TYPES) {
    for (const quality of QUALITIES) {
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, quality));
      // A browser that cannot write a type hands back a PNG instead.
      if (blob?.type === type && blob.size <= MAX_AVATAR_BYTES)
        return ethers.utils.hexlify(new Uint8Array(await blob.arrayBuffer()));
    }
  }
  throw new Error("That picture is too detailed to store. Try a simpler one.");
};
