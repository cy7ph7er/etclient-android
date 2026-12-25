/**
 * Zero-dependency generator for original DARK OBSIDIAN / SILVER monochrome prism
 * Android launcher icons (adaptive VectorDrawable XML + mipmap PNGs).
 * Zero blue fill, zero "EtLab" text, zero Etuwa Concepts / Etlab Infotech visuals.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const RES_DIR = path.resolve('android/app/src/main/res');

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

function pointInTri(px, py, ax, ay, bx, by, cx, cy) {
  const v0x = cx - ax, v0y = cy - ay;
  const v1x = bx - ax, v1y = by - ay;
  const v2x = px - ax, v2y = py - ay;
  const dot00 = v0x * v0x + v0y * v0y;
  const dot01 = v0x * v1x + v0y * v1y;
  const dot02 = v0x * v2x + v0y * v2y;
  const dot11 = v1x * v1x + v1y * v1y;
  const dot12 = v1x * v2x + v1y * v2y;
  const inv = 1 / (dot00 * dot11 - dot01 * dot01);
  const u = (dot11 * dot02 - dot01 * dot12) * inv;
  const v = (dot00 * dot12 - dot01 * dot02) * inv;
  return u >= 0 && v >= 0 && u + v <= 1;
}

function pointInQuad(px, py, p1, p2, p3, p4) {
  return (
    pointInTri(px, py, p1[0], p1[1], p2[0], p2[1], p3[0], p3[1]) ||
    pointInTri(px, py, p1[0], p1[1], p3[0], p3[1], p4[0], p4[1])
  );
}

function lerp(a, b, t) {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function blendPixel(buf, idx, r, g, b, a) {
  const sa = Math.max(0, Math.min(1, a));
  const da = buf[idx + 3] / 255;
  const outA = sa + da * (1 - sa);
  if (outA <= 0) return;
  buf[idx] = Math.round((r * sa + buf[idx] * da * (1 - sa)) / outA);
  buf[idx + 1] = Math.round((g * sa + buf[idx + 1] * da * (1 - sa)) / outA);
  buf[idx + 2] = Math.round((b * sa + buf[idx + 2] * da * (1 - sa)) / outA);
  buf[idx + 3] = Math.round(outA * 255);
}

function insideRoundedRect(x, y, rx, ry, rw, rh, rad) {
  if (x < rx || x > rx + rw || y < ry || y > ry + rh) return false;
  const cx = Math.max(rx + rad, Math.min(rx + rw - rad, x));
  const cy = Math.max(ry + rad, Math.min(ry + rh - rad, y));
  const dx = x - cx, dy = y - cy;
  return dx * dx + dy * dy <= rad * rad;
}

function renderObsidianPrismPng(size, { roundMask = false, transparentBg = false, scale = 1.0 } = {}) {
  const rgba = Buffer.alloc(size * size * 4);
  const samples = 2;

  const tx = (x) => (x - 54) * scale + 54;
  const ty = (y) => (y - 52) * scale + 54;

  const topP = [[tx(54), ty(20)], [tx(82), ty(36)], [tx(54), ty(52)], [tx(26), ty(36)]];
  const leftP = [[tx(26), ty(36)], [tx(54), ty(52)], [tx(54), ty(84)], [tx(26), ty(68)]];
  const rightP = [[tx(82), ty(36)], [tx(54), ty(52)], [tx(54), ty(84)], [tx(82), ty(68)]];
  const shineP = [[tx(54), ty(31)], [tx(70), ty(40.5)], [tx(54), ty(50)], [tx(38), ty(40.5)]];

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let ar = 0, ag = 0, ab = 0, aa = 0;
      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const u = ((px + (sx + 0.5) / samples) / size) * 108;
          const v = ((py + (sy + 0.5) / samples) / size) * 108;

          let gray = 0, pa = 0;

          if (!transparentBg) {
            const bgOk = roundMask
              ? (u - 54) ** 2 + (v - 54) ** 2 <= 48 ** 2
              : insideRoundedRect(u, v, 6, 6, 96, 96, 26);
            if (bgOk) {
              const dist = Math.hypot(u - 34, v - 24) / 86;
              gray = Math.round(Math.max(0, 1 - dist) * 28);
              pa = 1;
            }
          }

          if (pointInQuad(u, v, topP[0], topP[1], topP[2], topP[3])) {
            const t = (v - ty(20)) / (32 * scale);
            gray = lerp(218, 34, t);
            pa = 1;
            if (pointInQuad(u, v, shineP[0], shineP[1], shineP[2], shineP[3])) {
              gray = lerp(gray, 255, 0.36);
            }
          } else if (pointInQuad(u, v, leftP[0], leftP[1], leftP[2], leftP[3])) {
            const t = (v - ty(36)) / (48 * scale);
            gray = lerp(52, 8, t);
            pa = 1;
          } else if (pointInQuad(u, v, rightP[0], rightP[1], rightP[2], rightP[3])) {
            const t = (v - ty(36)) / (48 * scale);
            gray = lerp(165, 16, t);
            pa = 1;
          }

          ar += gray * pa;
          ag += gray * pa;
          ab += gray * pa;
          aa += pa;
        }
      }
      const n = samples * samples;
      const outA = aa / n;
      const idx = (py * size + px) * 4;
      if (outA > 0) {
        blendPixel(rgba, idx, ar / aa, ag / aa, ab / aa, outA);
      }
    }
  }

  return encodePng(size, size, rgba);
}

function writeFileEnsure(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content);
}

const bgVector = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:aapt="http://schemas.android.com/aapt"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path android:pathData="M0,0h108v108h-108z">
        <aapt:attr name="android:fillColor">
            <gradient
                android:type="radial"
                android:centerX="34"
                android:centerY="24"
                android:gradientRadius="84">
                <item android:offset="0.0" android:color="#FF1C1C1C" />
                <item android:offset="0.54" android:color="#FF080808" />
                <item android:offset="1.0" android:color="#FF000000" />
            </gradient>
        </aapt:attr>
    </path>
    <path
        android:pathData="M54,17 A37,37 0 1,1 53.99,17 Z"
        android:fillColor="#00000000"
        android:strokeWidth="1.1"
        android:strokeColor="#1AFFFFFF" />
</vector>
`;

const fgVector = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:aapt="http://schemas.android.com/aapt"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <group
        android:pivotX="54"
        android:pivotY="54"
        android:scaleX="0.78"
        android:scaleY="0.78"
        android:translateY="2">
        <path
            android:pathData="M54,20 L82,36 L54,52 L26,36 Z"
            android:strokeWidth="1.25"
            android:strokeColor="#99FFFFFF"
            android:strokeLineJoin="round">
            <aapt:attr name="android:fillColor">
                <gradient android:startX="32" android:startY="20" android:endX="76" android:endY="52" android:type="linear">
                    <item android:offset="0.0" android:color="#E0E5E5E5" />
                    <item android:offset="0.52" android:color="#FF525252" />
                    <item android:offset="1.0" android:color="#FF1A1A1A" />
                </gradient>
            </aapt:attr>
        </path>
        <path
            android:pathData="M26,36 L54,52 L54,84 L26,68 Z"
            android:strokeWidth="1.2"
            android:strokeColor="#55D4D4D4"
            android:strokeLineJoin="round">
            <aapt:attr name="android:fillColor">
                <gradient android:startX="26" android:startY="36" android:endX="54" android:endY="84" android:type="linear">
                    <item android:offset="0.0" android:color="#FF2E2E2E" />
                    <item android:offset="1.0" android:color="#FF050505" />
                </gradient>
            </aapt:attr>
        </path>
        <path
            android:pathData="M82,36 L54,52 L54,84 L82,68 Z"
            android:strokeWidth="1.2"
            android:strokeColor="#66F5F5F5"
            android:strokeLineJoin="round">
            <aapt:attr name="android:fillColor">
                <gradient android:startX="82" android:startY="36" android:endX="54" android:endY="84" android:type="linear">
                    <item android:offset="0.0" android:color="#CCA3A3A3" />
                    <item android:offset="0.52" android:color="#FF262626" />
                    <item android:offset="1.0" android:color="#FF0A0A0A" />
                </gradient>
            </aapt:attr>
        </path>
        <path
            android:pathData="M54,31 L70,40.5 L54,50 L38,40.5 Z"
            android:fillColor="#38FFFFFF" />
        <path
            android:pathData="M54,52 L54,84"
            android:strokeWidth="1.25"
            android:strokeColor="#99FFFFFF" />
        <path
            android:pathData="M40,60 L48,64.5"
            android:strokeWidth="2.0"
            android:strokeLineCap="round"
            android:strokeColor="#80FFFFFF" />
        <path
            android:pathData="M68,60 L60,64.5"
            android:strokeWidth="2.0"
            android:strokeLineCap="round"
            android:strokeColor="#A0FFFFFF" />
    </group>
</vector>
`;

const monoVector = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <group
        android:pivotX="54"
        android:pivotY="54"
        android:scaleX="0.78"
        android:scaleY="0.78"
        android:translateY="2">
        <path android:pathData="M54,20 L82,36 L54,52 L26,36 Z" android:fillColor="#FFFFFFFF" />
        <path android:pathData="M26,36 L54,52 L54,84 L26,68 Z" android:fillColor="#CCFFFFFF" />
        <path android:pathData="M82,36 L54,52 L54,84 L82,68 Z" android:fillColor="#99FFFFFF" />
    </group>
</vector>
`;

const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_background" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
    <monochrome android:drawable="@drawable/ic_launcher_monochrome" />
</adaptive-icon>
`;

writeFileEnsure(path.join(RES_DIR, 'drawable/ic_launcher_background.xml'), bgVector);
writeFileEnsure(path.join(RES_DIR, 'drawable/ic_launcher_foreground.xml'), fgVector);
writeFileEnsure(path.join(RES_DIR, 'drawable/ic_launcher_monochrome.xml'), monoVector);
const staleV24 = path.join(RES_DIR, 'drawable-v24/ic_launcher_foreground.xml');
if (fs.existsSync(staleV24)) fs.rmSync(staleV24);
writeFileEnsure(path.join(RES_DIR, 'mipmap-anydpi-v26/ic_launcher.xml'), adaptiveXml);
writeFileEnsure(path.join(RES_DIR, 'mipmap-anydpi-v26/ic_launcher_round.xml'), adaptiveXml);

const densities = [
  { name: 'mdpi', legacy: 48, fg: 108 },
  { name: 'hdpi', legacy: 72, fg: 162 },
  { name: 'xhdpi', legacy: 96, fg: 216 },
  { name: 'xxhdpi', legacy: 144, fg: 324 },
  { name: 'xxxhdpi', legacy: 192, fg: 432 },
];

for (const d of densities) {
  const dir = path.join(RES_DIR, `mipmap-${d.name}`);
  writeFileEnsure(path.join(dir, 'ic_launcher.png'), renderObsidianPrismPng(d.legacy, { roundMask: false, transparentBg: false, scale: 1.0 }));
  writeFileEnsure(path.join(dir, 'ic_launcher_round.png'), renderObsidianPrismPng(d.legacy, { roundMask: true, transparentBg: false, scale: 0.96 }));
  writeFileEnsure(path.join(dir, 'ic_launcher_foreground.png'), renderObsidianPrismPng(d.fg, { transparentBg: true, scale: 0.78 }));
}

console.log('Generated OBSIDIAN/SILVER monochrome adaptive icons and mipmaps in', RES_DIR);
