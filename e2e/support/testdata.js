// Sample files used by the tests. Every file is written to
// test-data/generated/ and attached to the HTML report, so after a run you
// can open exactly what was uploaded.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import ExcelJS from "exceljs";
import { DATA_DIR } from "./env.js";

fs.mkdirSync(DATA_DIR, { recursive: true });
const out = (name) => path.join(DATA_DIR, name);

/** Header row of the institute template, as the server serves it. */
export function headersFromCsv(csvText) {
  return csvText.replace(/^﻿/, "").split(/\r?\n/)[0].split(",").map((h) => h.replace(/^"|"$/g, "").trim());
}

const csvCell = (v) => {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** rows: array of {Header: value}. Missing headers are left blank. */
export function writeCsv(name, headers, rows) {
  const lines = [headers.map(csvCell).join(",")];
  for (const r of rows) lines.push(headers.map((h) => csvCell(r[h])).join(","));
  const p = out(name);
  fs.writeFileSync(p, lines.join("\r\n"), "utf8");
  return p;
}

export async function writeXlsx(name, headers, rows, sheet = "Students") {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(sheet);
  ws.addRow(headers);
  for (const r of rows) ws.addRow(headers.map((h) => (r[h] == null ? "" : r[h])));
  const p = out(name);
  await wb.xlsx.writeFile(p);
  return p;
}

/** A small valid PNG of a solid colour (no image library needed). */
export function writePng(name, w = 1200, h = 628, rgb = [79, 70, 229]) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const row = Buffer.alloc(1 + w * 3);
  for (let x = 0; x < w; x++) { row[1 + x * 3] = rgb[0]; row[2 + x * 3] = rgb[1]; row[3 + x * 3] = rgb[2]; }
  const raw = Buffer.concat(Array.from({ length: h }, () => row));
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0)),
  ]);
  const p = out(name);
  fs.writeFileSync(p, png);
  return p;
}

/** A one-page text PDF resume, written by hand so no PDF library is needed. */
export function writeResumePdf(name, lines) {
  const esc = (s) => s.replace(/[\\()]/g, (m) => "\\" + m);
  const text = lines.map((l, i) => `BT /F1 ${i === 0 ? 18 : 11} Tf 60 ${760 - i * 22} Td (${esc(l)}) Tj ET`).join("\n");
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${Buffer.byteLength(text)} >>\nstream\n${text}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [];
  objs.forEach((o, i) => { offsets.push(Buffer.byteLength(pdf)); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`
       + offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")
       + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  const p = out(name);
  fs.writeFileSync(p, pdf);
  return p;
}

export function writeText(name, content) {
  const p = out(name);
  fs.writeFileSync(p, content, "utf8");
  return p;
}

/** Attach a generated file to the current test's report entry. */
export async function attachFile(testInfo, filePath, description) {
  await testInfo.attach(description || path.basename(filePath), { path: filePath });
}
