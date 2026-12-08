const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const SOURCE_LOGO = path.join(__dirname, "../logo-elingno.png");
const PUBLIC_DIR = path.join(__dirname, "../public");
const ICONS_DIR = path.join(PUBLIC_DIR, "icons");

// Exact brand background color sampled from logo-elingno.png (#FE4F1A)
const BRAND_BG = { r: 254, g: 79, b: 26 };

/**
 * Pack multiple PNG buffers (16x16, 32x32, 48x48) into a standard Windows/Web .ico file.
 */
function buildIcoFromPngs(entries) {
  const count = entries.length;
  const headerSize = 6 + count * 16;
  const header = Buffer.alloc(headerSize);

  // ICONDIR header
  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 2); // Type 1 = ICO
  header.writeUInt16LE(count, 4); // Number of images

  let offset = headerSize;
  const buffers = [header];

  entries.forEach((entry, idx) => {
    const dirOffset = 6 + idx * 16;
    const sizeByte = entry.size >= 256 ? 0 : entry.size;
    header.writeUInt8(sizeByte, dirOffset); // Width
    header.writeUInt8(sizeByte, dirOffset + 1); // Height
    header.writeUInt8(0, dirOffset + 2); // Color palette
    header.writeUInt8(0, dirOffset + 3); // Reserved
    header.writeUInt16LE(1, dirOffset + 4); // Color planes
    header.writeUInt16LE(32, dirOffset + 6); // Bits per pixel (32-bit RGBA)
    header.writeUInt32LE(entry.buffer.length, dirOffset + 8); // Image byte size
    header.writeUInt32LE(offset, dirOffset + 12); // Image offset

    buffers.push(entry.buffer);
    offset += entry.buffer.length;
  });

  return Buffer.concat(buffers);
}

async function generateAllIcons() {
  if (!fs.existsSync(SOURCE_LOGO)) {
    throw new Error(`Source logo not found at: ${SOURCE_LOGO}`);
  }

  if (!fs.existsSync(ICONS_DIR)) {
    fs.mkdirSync(ICONS_DIR, { recursive: true });
  }

  // 1. Browser navigation favicons (preserve transparent rounded corners)
  const png16 = await sharp(SOURCE_LOGO)
    .resize(16, 16, { fit: "contain" })
    .png({ quality: 100 })
    .toBuffer();
  const png32 = await sharp(SOURCE_LOGO)
    .resize(32, 32, { fit: "contain" })
    .png({ quality: 100 })
    .toBuffer();
  const png48 = await sharp(SOURCE_LOGO)
    .resize(48, 48, { fit: "contain" })
    .png({ quality: 100 })
    .toBuffer();
  const png96 = await sharp(SOURCE_LOGO)
    .resize(96, 96, { fit: "contain" })
    .png({ quality: 100 })
    .toBuffer();

  fs.writeFileSync(path.join(PUBLIC_DIR, "favicon-16x16.png"), png16);
  fs.writeFileSync(path.join(PUBLIC_DIR, "favicon-32x32.png"), png32);
  fs.writeFileSync(path.join(PUBLIC_DIR, "favicon-96x96.png"), png96);

  const icoBuffer = buildIcoFromPngs([
    { size: 16, buffer: png16 },
    { size: 32, buffer: png32 },
    { size: 48, buffer: png48 },
  ]);
  fs.writeFileSync(path.join(PUBLIC_DIR, "favicon.ico"), icoBuffer);

  // 2. iOS Home Screen icon (180x180, flattened on #FE4F1A so iOS never shows black corners)
  const appleTouchBuffer = await sharp(SOURCE_LOGO)
    .flatten({ background: BRAND_BG })
    .resize(180, 180, { fit: "cover" })
    .png({ quality: 100 })
    .toBuffer();
  fs.writeFileSync(path.join(PUBLIC_DIR, "apple-touch-icon.png"), appleTouchBuffer);
  fs.writeFileSync(path.join(ICONS_DIR, "apple-touch-icon.png"), appleTouchBuffer);

  // 3. PWA Standard Icons (purpose: "any" - transparent rounded corners)
  await sharp(SOURCE_LOGO)
    .resize(192, 192, { fit: "contain" })
    .png({ quality: 100 })
    .toFile(path.join(ICONS_DIR, "icon-192x192.png"));

  await sharp(SOURCE_LOGO)
    .resize(512, 512, { fit: "contain" })
    .png({ quality: 100 })
    .toFile(path.join(ICONS_DIR, "icon-512x512.png"));

  // 4. Android Home Screen Maskable Icons (purpose: "maskable" - full-bleed #FE4F1A background)
  await sharp(SOURCE_LOGO)
    .flatten({ background: BRAND_BG })
    .resize(192, 192, { fit: "cover" })
    .png({ quality: 100 })
    .toFile(path.join(ICONS_DIR, "icon-maskable-192x192.png"));

  await sharp(SOURCE_LOGO)
    .flatten({ background: BRAND_BG })
    .resize(512, 512, { fit: "cover" })
    .png({ quality: 100 })
    .toFile(path.join(ICONS_DIR, "icon-maskable-512x512.png"));

  // Remove old green placeholder SVG if present
  const legacySvg = path.join(ICONS_DIR, "icon.svg");
  if (fs.existsSync(legacySvg)) {
    fs.unlinkSync(legacySvg);
  }

  console.log("All Elingno PWA & browser icons generated successfully from logo-elingno.png!");
}

generateAllIcons().catch((err) => {
  console.error("Failed to generate icons:", err);
  process.exit(1);
});
