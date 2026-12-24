import QRCode from 'qrcode';
import { writeFileSync } from 'node:fs';

/** Writes a short Y4M video (what Chromium's fake camera plays) showing the given text as a QR code. */
export function writeQrVideo(path: string, text: string) {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const n = qr.modules.size, scale = Math.floor(200 / (n + 8)), quiet = 4;
  const W = 320, H = 240, side = (n + 2 * quiet) * scale, ox = Math.floor((W - side) / 2), oy = Math.floor((H - side) / 2);
  const y = Buffer.alloc(W * H, 235); // white
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (!qr.modules.get(r, c)) continue;
    for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) y[(oy + (r + quiet) * scale + dy) * W + ox + (c + quiet) * scale + dx] = 16; // black
  }
  const uv = Buffer.alloc((W / 2) * (H / 2) * 2, 128);
  const frame = Buffer.concat([Buffer.from('FRAME\n'), y, uv]);
  const header = Buffer.from(`YUV4MPEG2 W${W} H${H} F10:1 Ip A1:1 C420jpeg\n`);
  writeFileSync(path, Buffer.concat([header, ...Array.from({ length: 30 }, () => frame)]));
}
