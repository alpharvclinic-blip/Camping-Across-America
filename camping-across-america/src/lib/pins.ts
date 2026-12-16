export type PinMotif = 'tent' | 'bag' | 'park' | 'dining';

export const PIN_MOTIF_BY_CATEGORY: Record<string, PinMotif> = {
  'thousand-trails': 'tent',
  encore: 'tent',
  'passport-america': 'tent',
  'passport-winter': 'tent',
  'bass-pro': 'bag',
  cabelas: 'bag',
  walmart: 'bag',
  'cracker-barrel': 'dining',
  'national-parks': 'park',
};

export const PIN_INK_BY_CATEGORY: Record<string, string> = {
  'cracker-barrel': '#31250F',
};

const PIN_WIDTH = 36;
const PIN_HEIGHT = 44;
const PIN_PIXEL_RATIO = 3;
const CREAM = '#FFFDF8';

function tracePin(ctx: CanvasRenderingContext2D, color: string): void {
  const cx = 18;
  const cy = 16.6;
  const radius = 13.5;
  const tipY = 41.4;
  ctx.beginPath();
  ctx.moveTo(cx, tipY);
  ctx.bezierCurveTo(cx - 4.2, tipY - 8.4, cx - radius - 0.8, cy + 8.6, cx - radius, cy);
  ctx.arc(cx, cy, radius, Math.PI, Math.PI * 2, false);
  ctx.bezierCurveTo(cx + radius + 0.8, cy + 8.6, cx + 4.2, tipY - 8.4, cx, tipY);
  ctx.closePath();
  ctx.fillStyle = color;
}

function drawTent(ctx: CanvasRenderingContext2D, ink: string, body: string): void {
  const cx = 18;
  const cy = 16.4;
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 6.4);
  ctx.lineTo(cx - 7.4, cy + 5.1);
  ctx.lineTo(cx + 7.4, cy + 5.1);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(cx, cy + 0.7);
  ctx.lineTo(cx - 2.3, cy + 5.15);
  ctx.lineTo(cx + 2.3, cy + 5.15);
  ctx.closePath();
  ctx.fill();
}

function drawBag(ctx: CanvasRenderingContext2D, ink: string): void {
  const cx = 18;
  const cy = 16.8;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.75;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy - 1.9, 3.2, Math.PI, Math.PI * 2, false);
  ctx.stroke();
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.roundRect(cx - 5.8, cy - 2.1, 11.6, 8.4, 1.8);
  ctx.fill();
}

function drawPark(ctx: CanvasRenderingContext2D, ink: string): void {
  const cx = 18;
  const cy = 16.4;
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.moveTo(cx - 7.8, cy + 5.2);
  ctx.lineTo(cx - 1.9, cy - 5.9);
  ctx.lineTo(cx + 1.3, cy - 0.7);
  ctx.lineTo(cx + 3.4, cy - 3.4);
  ctx.lineTo(cx + 7.9, cy + 5.2);
  ctx.closePath();
  ctx.fill();
  // A small snow cap cutout gives the mountain a little character.
  ctx.fillStyle = '#795548';
  ctx.beginPath();
  ctx.moveTo(cx - 1.9, cy - 5.9);
  ctx.lineTo(cx - 0.3, cy - 2.2);
  ctx.lineTo(cx - 1.6, cy - 1.4);
  ctx.lineTo(cx - 2.9, cy - 2.8);
  ctx.closePath();
  ctx.fill();
}

function drawDining(ctx: CanvasRenderingContext2D, ink: string): void {
  const cx = 18;
  const cy = 16.3;
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 1.35;
  // Fork
  ctx.beginPath();
  ctx.moveTo(cx - 4.7, cy - 5.3);
  ctx.lineTo(cx - 4.7, cy - 2.1);
  ctx.moveTo(cx - 3.1, cy - 5.3);
  ctx.lineTo(cx - 3.1, cy - 2.1);
  ctx.moveTo(cx - 1.5, cy - 5.3);
  ctx.lineTo(cx - 1.5, cy - 2.1);
  ctx.moveTo(cx - 4.7, cy - 2.1);
  ctx.quadraticCurveTo(cx - 3.1, cy - 0.5, cx - 1.5, cy - 2.1);
  ctx.moveTo(cx - 3.1, cy - 1.2);
  ctx.lineTo(cx - 3.1, cy + 5.3);
  ctx.stroke();
  // Knife
  ctx.beginPath();
  ctx.moveTo(cx + 2.3, cy - 5.4);
  ctx.quadraticCurveTo(cx + 5.1, cy - 2.6, cx + 3.6, cy + 1.1);
  ctx.lineTo(cx + 2.3, cy + 1.1);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(cx + 2.3, cy + 1.7, 1.55, 3.6);
}

function drawMotif(ctx: CanvasRenderingContext2D, motif: PinMotif, ink: string, body: string): void {
  if (motif === 'tent') drawTent(ctx, ink, body);
  else if (motif === 'bag') drawBag(ctx, ink);
  else if (motif === 'park') drawPark(ctx, ink);
  else drawDining(ctx, ink);
}

export interface PinSprite {
  data: ImageData;
  pixelRatio: number;
}

export function createPinSprite(categoryId: string, color: string): PinSprite {
  const canvas = document.createElement('canvas');
  canvas.width = PIN_WIDTH * PIN_PIXEL_RATIO;
  canvas.height = PIN_HEIGHT * PIN_PIXEL_RATIO;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas not available');
  ctx.scale(PIN_PIXEL_RATIO, PIN_PIXEL_RATIO);

  // Soft drop shadow under the pin.
  ctx.save();
  ctx.shadowColor = 'rgba(7, 24, 17, 0.38)';
  ctx.shadowBlur = 4.4 * PIN_PIXEL_RATIO;
  ctx.shadowOffsetY = 2.1 * PIN_PIXEL_RATIO;
  tracePin(ctx, color);
  ctx.fill();
  ctx.restore();

  // Cream rim keeps every pin crisp on both pale and dark map tiles.
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = CREAM;
  ctx.lineWidth = 2.35;
  tracePin(ctx, color);
  ctx.stroke();
  tracePin(ctx, color);
  ctx.fill();
  ctx.restore();

  // Subtle top highlight inside the pin head.
  ctx.save();
  tracePin(ctx, color);
  ctx.clip();
  const shine = ctx.createLinearGradient(0, 2, 0, 22);
  shine.addColorStop(0, 'rgba(255,255,255,0.24)');
  shine.addColorStop(0.55, 'rgba(255,255,255,0.04)');
  shine.addColorStop(1, 'rgba(0,0,0,0.08)');
  ctx.fillStyle = shine;
  ctx.fillRect(0, 0, PIN_WIDTH, PIN_HEIGHT);
  ctx.restore();

  const ink = PIN_INK_BY_CATEGORY[categoryId] ?? CREAM;
  const motif = PIN_MOTIF_BY_CATEGORY[categoryId] ?? 'tent';
  drawMotif(ctx, motif, ink, color);

  return {
    data: ctx.getImageData(0, 0, canvas.width, canvas.height),
    pixelRatio: PIN_PIXEL_RATIO,
  };
}
