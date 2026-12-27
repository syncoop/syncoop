import { createCanvas, loadImage } from '@napi-rs/canvas';

const WIDTH = 800;
const HEIGHT = 600;
const FIELD = 85 * Math.PI / 180; // Seen in the width
const TILT = 10 * Math.PI / 180; // A building is higher than the camera

/** Flat view in one direction of a picture which shows everything around. `turn` is the angle from its middle, in degrees. */
export async function cropAround(content, turn) {
  const image = await loadImage(content);
  const { width, height } = image;
  const source = createCanvas(width, height).getContext('2d');
  source.drawImage(image, 0, 0);
  const { data } = source.getImageData(0, 0, width, height);
  const canvas = createCanvas(WIDTH, HEIGHT);
  const context = canvas.getContext('2d');
  const view = context.createImageData(WIDTH, HEIGHT);
  const distance = WIDTH / 2 / Math.tan(FIELD / 2);
  const [sin, cos] = [Math.sin(TILT), Math.cos(TILT)];
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const [right, up] = [x - WIDTH / 2, HEIGHT / 2 - y];
      const front = distance * cos - up * sin;
      const top = distance * sin + up * cos;
      const longitude = Math.atan2(right, front) / (2 * Math.PI) + turn / 360 + 0.5;
      const latitude = 0.5 - Math.atan2(top, Math.hypot(right, front)) / Math.PI;
      // Between the four nearest points: the view is larger than its part of the picture
      const [px, py] = [(longitude - Math.floor(longitude)) * width, Math.min(height - 1, Math.max(0, latitude * height))];
      const [left, high] = [Math.floor(px) % width, Math.floor(py)];
      const [nextx, nexty, dx, dy] = [(left + 1) % width, Math.min(height - 1, high + 1), px - Math.floor(px), py - high];
      const [a, b, c, d] = [[left, high], [nextx, high], [left, nexty], [nextx, nexty]].map(([column, line]) => (line * width + column) * 4);
      const target = (y * WIDTH + x) * 4;
      for (let color = 0; color < 3; color++) {
        view.data[target + color] = (data[a + color] * (1 - dx) + data[b + color] * dx) * (1 - dy) + (data[c + color] * (1 - dx) + data[d + color] * dx) * dy;
      }
      view.data[target + 3] = 255;
    }
  }
  context.putImageData(view, 0, 0);
  return canvas.toBuffer('image/jpeg', 85);
}
