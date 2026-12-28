import * as THREE from "three";

export const CLAY = "#d4774a";
export const GLAZE = "#17211c";
const WIDTH = 2048;
const HEIGHT = 1024;
const KEY = 64;

const NOTES = [
  ["Lunch at one?", 0.02, 0.45, -0.04],
  ["Make it half past.", 0.05, 0.57, 0.03],
  ["See you there", 0.37, 0.46, 0.04],
  ["Bring the boat", 0.4, 0.58, -0.03],
  ["Which harbour?", 0.68, 0.45, -0.03],
  ["The old one.", 0.73, 0.57, 0.04],
];

const drawBand = (context, top, height) => {
  context.fillStyle = GLAZE;
  context.fillRect(0, top * HEIGHT, WIDTH, height * HEIGHT);
};

/** One turn of a Greek key, repeated around the pot. */
const drawKeys = (context, top) => {
  const unit = KEY / 8;
  const y = top * HEIGHT;
  context.strokeStyle = CLAY;
  context.lineWidth = unit;
  context.lineJoin = "miter";
  context.beginPath();
  for (let x = 0; x < WIDTH; x += KEY) {
    context.moveTo(x, y + KEY - unit);
    [[0, 0.5], [6.5, 0.5], [6.5, 5], [3, 5], [3, 3], [4.5, 3]].forEach(([dx, dy]) =>
      context.lineTo(x + dx * unit, y + dy * unit)
    );
    context.moveTo(x, y + KEY - unit);
    context.lineTo(x + KEY, y + KEY - unit);
  }
  context.stroke();
};

const drawNote = (context, [text, x, y, tilt]) => {
  context.save();
  context.translate(x * WIDTH, y * HEIGHT);
  context.rotate(tilt);
  context.fillStyle = GLAZE;
  context.fillText(text, 0, 0);
  context.restore();
};

const drawGrain = (context) => {
  for (let index = 0; index < 5000; index += 1) {
    context.fillStyle = index % 2 ? "rgb(255 225 190 / 0.10)" : "rgb(60 20 5 / 0.12)";
    context.fillRect((index * 733) % WIDTH, (index * index * 7) % HEIGHT, 2 + (index % 3), 2);
  }
};

/** The unrolled outside of the pot: glazed bands, two rows of keys and a few messages. */
export const createPaint = (fontFamily) => {
  const canvas = Object.assign(document.createElement("canvas"), { width: WIDTH, height: HEIGHT });
  const context = canvas.getContext("2d");
  context.fillStyle = CLAY;
  context.fillRect(0, 0, WIDTH, HEIGHT);

  drawBand(context, 0, 0.2);
  drawBand(context, 0.25, 0.1);
  drawBand(context, 0.64, 0.1);
  drawBand(context, 0.78, 0.22);
  drawKeys(context, 0.268);
  drawKeys(context, 0.658);
  context.font = `600 66px ${fontFamily}`;
  NOTES.forEach((note) => drawNote(context, note));
  drawGrain(context);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
};
