import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateRawSync } from "node:zlib";

const rootDir = dirname(dirname(fileURLToPath(import.meta.url)));
const bundleDir = join(rootDir, "geolibre-plugin");
const manifestPath = join(bundleDir, "plugin.json");
const CRC_TABLE = createCrcTable();
const FIXED_DOS_DATE_TIME = { date: (1 << 5) | 1, time: 0 };

const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
const outputPath = join(bundleDir, `${manifest.id}-${manifest.version}.zip`);

const entries = [
  ["plugin.json", manifestPath],
  [manifest.entry, join(bundleDir, manifest.entry)],
  ["LICENSE", join(rootDir, "LICENSE")],
];

if (manifest.style) {
  entries.push([manifest.style, join(bundleDir, manifest.style)]);
}

try {
  const shotsDir = join(bundleDir, "screenshots");
  const shotFiles = (await readdir(shotsDir))
    .filter((f) => /\.(?:png|jpe?g|webp)$/i.test(f))
    .sort();
  for (const f of shotFiles) {
    entries.push([`screenshots/${f}`, join(shotsDir, f)]);
  }
} catch {
  // Optional marketplace catalog screenshots directory
}

await mkdir(bundleDir, { recursive: true });
const zip = await createZip(entries);
await writeFile(outputPath, zip);
const sha256 = createHash("sha256").update(zip).digest("hex");
console.log(`Created ${outputPath} (${zip.length} bytes)`);
console.log(`SHA-256 ${sha256}`);

async function createZip(items) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const [name, filePath] of items) {
    const rawData = await readFile(filePath);
    const deflated = deflateRawSync(rawData, { level: 9 });
    const useDeflate = deflated.length < rawData.length;
    const payload = useDeflate ? deflated : rawData;
    const method = useDeflate ? 8 : 0;
    const encodedName = Buffer.from(name, "utf8");
    const crc = crc32(rawData);
    const { date, time } = FIXED_DOS_DATE_TIME;

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6);
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(time, 10);
    localHeader.writeUInt16LE(date, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(rawData.length, 22);
    localHeader.writeUInt16LE(encodedName.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, encodedName, payload);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(time, 12);
    centralHeader.writeUInt16LE(date, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(rawData.length, 24);
    centralHeader.writeUInt16LE(encodedName.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, encodedName);
    offset += localHeader.length + encodedName.length + payload.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const endRecord = Buffer.alloc(22);
  endRecord.writeUInt32LE(0x06054b50, 0);
  endRecord.writeUInt16LE(0, 4);
  endRecord.writeUInt16LE(0, 6);
  endRecord.writeUInt16LE(items.length, 8);
  endRecord.writeUInt16LE(items.length, 10);
  endRecord.writeUInt32LE(centralDirectory.length, 12);
  endRecord.writeUInt32LE(offset, 16);
  endRecord.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDirectory, endRecord]);
}

function crc32(data) {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ byte) & 0xff];
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createCrcTable() {
  const table = new Uint32Array(256);
  for (let index = 0; index < table.length; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[index] = value >>> 0;
  }
  return table;
}
