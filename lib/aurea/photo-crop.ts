/**
 * A photo crop is a point on the photo (0–1 across and down) that sits in the middle of the
 * frame, plus a zoom where 1 means "the photo just fills the frame". Zooming out stops when
 * the whole photo fits, and the photo never slides off an edge, leaving a gap.
 */
export type CropPoint = { x: number; y: number };

export const parsePoint = (position?: string): CropPoint => {
  const [x, y] = (position || "50% 50%").split(" ").map((value) => parseFloat(value));
  return { x: Number.isFinite(x) ? x / 100 : 0.5, y: Number.isFinite(y) ? y / 100 : 0.5 };
};

export const formatPoint = ({ x, y }: CropPoint) => `${Math.round(x * 1000) / 10}% ${Math.round(y * 1000) / 10}%`;

/** The smallest zoom: the whole photo fits inside the frame. */
export function minZoom(frameWidth: number, frameHeight: number, photoWidth: number, photoHeight: number) {
  const fit = Math.min(frameWidth / photoWidth, frameHeight / photoHeight);
  const fill = Math.max(frameWidth / photoWidth, frameHeight / photoHeight);
  return fit / fill;
}

/** Where the photo goes inside the frame, in pixels, and the point actually shown after clamping. */
export function cropLayout(frameWidth: number, frameHeight: number, photoWidth: number, photoHeight: number, point: CropPoint, zoom: number) {
  const fill = Math.max(frameWidth / photoWidth, frameHeight / photoHeight);
  const z = Math.max(minZoom(frameWidth, frameHeight, photoWidth, photoHeight), zoom || 1);
  const width = photoWidth * fill * z;
  const height = photoHeight * fill * z;
  const place = (frame: number, size: number, center: number) => {
    if (size <= frame) return { offset: (frame - size) / 2, center: 0.5 };
    const offset = Math.min(0, Math.max(frame - size, frame / 2 - center * size));
    return { offset, center: (frame / 2 - offset) / size };
  };
  const across = place(frameWidth, width, point.x);
  const down = place(frameHeight, height, point.y);
  return { left: across.offset, top: down.offset, width, height, zoom: z, point: { x: across.center, y: down.center } };
}
