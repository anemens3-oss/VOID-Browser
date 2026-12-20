/* Extracts 4 clean transparent PNG logos + multi-size Windows .ico files
 * from the user's 4-quadrant VOID logo sheet (q1..q4.png), and renders a
 * dark+light preview sheet for visual inspection. */
const fs = require("node:fs");
const path = require("node:path");
const { PNG } = require("pngjs");

const SRC_DIR = process.argv[2];
const OUT_DIR = process.argv[3];
const PREVIEW_DIR = process.argv[4];
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(PREVIEW_DIR, { recursive: true });

function lum(data, idx) {
  return Math.max(data[idx], data[idx + 1], data[idx + 2]);
}

function makeTransparent(png, { punchHoles = false, bgThresh = 42, holeThresh = 30 } = {}) {
  const { width: w, height: h, data } = png;
  const isBg = new Uint8Array(w * h);

  const queue = [];
  const trySeed = (x, y) => {
    const p = y * w + x;
    if (isBg[p]) return;
    if (lum(data, p * 4) <= bgThresh) {
      isBg[p] = 1;
      queue.push(p);
    }
  };

  for (let x = 0; x < w; x++) { trySeed(x, 0); trySeed(x, h - 1); }
  for (let y = 0; y < h; y++) { trySeed(0, y); trySeed(w - 1, y); }

  let head = 0;
  while (head < queue.length) {
    const p = queue[head++];
    const x = p % w, y = (p / w) | 0;
    if (x > 0) trySeed(x - 1, y);
    if (x < w - 1) trySeed(x + 1, y);
    if (y > 0) trySeed(x, y - 1);
    if (y < h - 1) trySeed(x, y + 1);
  }

  // For Logos 1, 2, 3: punch dark ambient interior holes (ring center / orbital gaps)
  if (punchHoles) {
    const visited = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      if (isBg[i] || visited[i] || lum(data, i * 4) > holeThresh) continue;
      const comp = [i];
      visited[i] = 1;
      let qh = 0;
      while (qh < comp.length) {
        const p = comp[qh++];
        const x = p % w, y = (p / w) | 0;
        const nb = [
          x > 0 ? p - 1 : -1,
          x < w - 1 ? p + 1 : -1,
          y > 0 ? p - w : -1,
          y < h - 1 ? p + w : -1,
        ];
        for (const n of nb) {
          if (n >= 0 && !isBg[n] && !visited[n] && lum(data, n * 4) <= holeThresh + 6) {
            visited[n] = 1;
            comp.push(n);
          }
        }
      }
      if (comp.length >= 60) {
        for (const p of comp) isBg[p] = 1;
      }
    }
  }

  // Smooth 1px anti-aliased edge on boundary pixels + remove residual dark halo
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const i = p * 4;
      if (isBg[p]) {
        data[i + 3] = 0;
        continue;
      }
      let touchesBg = false;
      for (let dy = -1; dy <= 1 && !touchesBg; dy++) {
        for (let dx = -1; dx <= 1 && !touchesBg; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx >= 0 && nx < w && ny >= 0 && ny < h && isBg[ny * w + nx]) touchesBg = true;
        }
      }
      if (touchesBg) {
        const l = lum(data, i);
        const a = Math.max(0, Math.min(255, Math.round(((l - bgThresh * 0.6) / 48) * 255)));
        data[i + 3] = a;
      } else {
        data[i + 3] = 255;
      }
    }
  }
}

function cropAndCenter(png, size = 256, padRatio = 0.08) {
  const { width: w, height: h, data } = png;
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = data[(y * w + x) * 4 + 3];
      if (a > 24) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX) throw new Error("Empty image after background removal");
  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  const inner = Math.round(size * (1 - padRatio * 2));
  const scale = Math.min(inner / bw, inner / bh);
  const tw = Math.round(bw * scale);
  const th = Math.round(bh * scale);
  const ox = Math.round((size - tw) / 2);
  const oy = Math.round((size - th) / 2);

  const out = new PNG({ width: size, height: size });
  out.data.fill(0);

  // Bilinear resize into centered square canvas
  for (let dy = 0; dy < th; dy++) {
    for (let dx = 0; dx < tw; dx++) {
      const sx = minX + (dx / scale);
      const sy = minY + (dy / scale);
      const x0 = Math.floor(sx), y0 = Math.floor(sy);
      const x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1);
      const fx = sx - x0, fy = sy - y0;
      const dIdx = ((oy + dy) * size + (ox + dx)) * 4;

      const idx = (x, y) => (y * w + x) * 4;
      const i00 = idx(x0, y0), i10 = idx(x1, y0), i01 = idx(x0, y1), i11 = idx(x1, y1);

      const a00 = data[i00 + 3], a10 = data[i10 + 3], a01 = data[i01 + 3], a11 = data[i11 + 3];
      const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
      const a = a00 * w00 + a10 * w10 + a01 * w01 + a11 * w11;
      if (a <= 0.5) continue;
      for (let c = 0; c < 3; c++) {
        const premul = data[i00 + c] * a00 * w00 + data[i10 + c] * a10 * w10 + data[i01 + c] * a01 * w01 + data[i11 + c] * a11 * w11;
        out.data[dIdx + c] = Math.min(255, Math.round(premul / a));
      }
      out.data[dIdx + 3] = Math.min(255, Math.round(a));
    }
  }
  return out;
}

function resizePng(src, size) {
  const { width: w, height: h, data } = src;
  const out = new PNG({ width: size, height: size });
  out.data.fill(0);
  const scale = size / w;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Box downsample for crisp small icons
      const x0 = Math.floor(x / scale), y0 = Math.floor(y / scale);
      const x1 = Math.min(w, Math.ceil((x + 1) / scale));
      const y1 = Math.min(h, Math.ceil((y + 1) / scale));
      let r = 0, g = 0, b = 0, a = 0, n = 0;
      for (let sy = y0; sy < y1; sy++) {
        for (let sx = x0; sx < x1; sx++) {
          const si = (sy * w + sx) * 4;
          const sa = data[si + 3];
          r += data[si] * sa;
          g += data[si + 1] * sa;
          b += data[si + 2] * sa;
          a += sa;
          n++;
        }
      }
      const di = (y * size + x) * 4;
      if (a > 0) {
        out.data[di] = Math.round(r / a);
        out.data[di + 1] = Math.round(g / a);
        out.data[di + 2] = Math.round(b / a);
        out.data[di + 3] = Math.round(a / n);
      }
    }
  }
  return out;
}

function buildIco(pngBuffersWithSizes) {
  // Windows PNG-in-ICO format (supported natively by Vista/7/8/10/11 & Electron)
  const count = pngBuffersWithSizes.length;
  const header = Buffer.alloc(6 + count * 16);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // icon type
  header.writeUInt16LE(count, 4);
  let offset = header.length;
  pngBuffersWithSizes.forEach(({ size, buf }, i) => {
    const e = 6 + i * 16;
    header.writeUInt8(size >= 256 ? 0 : size, e);
    header.writeUInt8(size >= 256 ? 0 : size, e + 1);
    header.writeUInt8(0, e + 2);
    header.writeUInt8(0, e + 3);
    header.writeUInt16LE(1, e + 4);
    header.writeUInt16LE(32, e + 6);
    header.writeUInt32LE(buf.length, e + 8);
    header.writeUInt32LE(offset, e + 12);
    offset += buf.length;
  });
  return Buffer.concat([header, ...pngBuffersWithSizes.map((x) => x.buf)]);
}

function compositePreview(logos) {
  const cell = 160;
  const sheet = new PNG({ width: cell * 4, height: cell * 2 });
  for (let y = 0; y < sheet.height; y++) {
    for (let x = 0; x < sheet.width; x++) {
      const i = (y * sheet.width + x) * 4;
      const isDark = y < cell;
      const c = isDark ? [15, 17, 22] : [242, 244, 248];
      sheet.data[i] = c[0]; sheet.data[i + 1] = c[1]; sheet.data[i + 2] = c[2]; sheet.data[i + 3] = 255;
    }
  }
  logos.forEach((logoPng, idx) => {
    const small = resizePng(logoPng, 128);
    for (const row of [0, 1]) {
      const ox = idx * cell + 16;
      const oy = row * cell + 16;
      for (let y = 0; y < 128; y++) {
        for (let x = 0; x < 128; x++) {
          const si = (y * 128 + x) * 4;
          const di = ((oy + y) * sheet.width + (ox + x)) * 4;
          const a = small.data[si + 3] / 255;
          sheet.data[di] = Math.round(small.data[si] * a + sheet.data[di] * (1 - a));
          sheet.data[di + 1] = Math.round(small.data[si + 1] * a + sheet.data[di + 1] * (1 - a));
          sheet.data[di + 2] = Math.round(small.data[si + 2] * a + sheet.data[di + 2] * (1 - a));
        }
      }
    }
  });
  fs.writeFileSync(path.join(PREVIEW_DIR, "logos_preview.png"), PNG.sync.write(sheet));
}

const processed = [];
const configs = [
  { punchHoles: true, bgThresh: 42, holeThresh: 28 },  // Logo 1: V ribbon (remove soft outer glow)
  { punchHoles: true, bgThresh: 42, holeThresh: 32 },  // Logo 2: Orbital chevron (punch inner gaps cleanly)
  { punchHoles: true, bgThresh: 34, holeThresh: 58 },  // Logo 3: Aperture ring (crisp inner hole)
  { punchHoles: false, bgThresh: 10, holeThresh: 10 }, // Logo 4: Obsidian planet (keep sphere 100% solid!)
];
for (let i = 1; i <= 4; i++) {
  const raw = PNG.sync.read(fs.readFileSync(path.join(SRC_DIR, `q${i}.png`)));
  // Trim bottom JPEG edge artifact inside quadrant 4 before flood-fill
  if (i === 4) {
    for (let y = raw.height - 46; y < raw.height; y++) {
      for (let x = 0; x < raw.width; x++) {
        const k = (y * raw.width + x) * 4;
        raw.data[k] = raw.data[k + 1] = raw.data[k + 2] = 0;
      }
    }
  }
  makeTransparent(raw, configs[i - 1]);
  const centered256 = cropAndCenter(raw, 256, 0.08);
  const png256 = PNG.sync.write(centered256);
  fs.writeFileSync(path.join(OUT_DIR, `void-logo-${i}.png`), png256);

  const sizes = [16, 32, 48, 64, 128, 256];
  const frames = sizes.map((sz) => ({
    size: sz,
    buf: sz === 256 ? png256 : PNG.sync.write(resizePng(centered256, sz)),
  }));
  fs.writeFileSync(path.join(OUT_DIR, `void-logo-${i}.ico`), buildIco(frames));
  processed.push(centered256);
  console.log(`LOGO ${i}: saved void-logo-${i}.png (${png256.length} B) + .ico`);
}
compositePreview(processed);
console.log("PREVIEW: logos_preview.png saved");
