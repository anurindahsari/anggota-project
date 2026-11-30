import ExcelJS from 'exceljs';
import { pool } from '../config/db.js';

// Laporan iuran per unit usaha (Excel) + pembacaan kembali file yang sudah dikoreksi.
// Iuran dihitung PER BULAN: tarif awal, lalu sampai dua perubahan (nominal baru + bulan mulai berlaku).
// Aturan 'seharusnya sudah dibayar sampai bulan ini' ada di fungsi SQL iuran_due() (lihat db/migrate.js);
// versi JS di bawah hanya untuk tampilan dan simulasi dampak, dan diuji sama dengan SQL.

export const SHEET = 'Laporan Iuran';
export const RATE_SHEET = 'Tarif Iuran';
const VERSION = 'v2';
const HEADERS = ['No', 'Nama pemilik', 'No. SPBU', 'Nama usaha', 'Iuran per bulan (Rp)', 'Seharusnya sampai bulan ini (Rp)', 'Sudah dibayar (Rp)', 'Kurang bayar (Rp)', 'Keterangan', 'Status (ubah jika perlu)', 'Catatan koreksi', 'ID Unit (jangan diubah)', 'Status saat diunduh'];
const HEADER_ROW = 4;
const FIRST_ROW = 5;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUSES = ['Lunas', 'Belum lunas'];
const MONTHS_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

// ---------- bulan (YM = { y, m } dengan m 1..12) ----------
const ymIndex = (ym) => ym.y * 12 + (ym.m - 1);
const ymFromIndex = (i) => ({ y: Math.floor(i / 12), m: (i % 12) + 1 });
const ymKey = (ym) => (ym ? `${ym.y}-${String(ym.m).padStart(2, '0')}` : null);
const ymLabel = (ym) => (ym ? `${MONTHS_ID[ym.m - 1]} ${ym.y}` : '');
const ymFromStr = (s) => (s ? { y: Number(s.slice(0, 4)), m: Number(s.slice(5, 7)) } : null);
export const nowYM = () => { const d = new Date(Date.now() + 7 * 3600 * 1000); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1 }; };

export async function getPeriod(db, periodId) {
  const cols = `id, name, amount_due, monthly_amount, change1_amount, change2_amount,
    to_char(start_date, 'YYYY-MM') AS start_s, to_char(end_date, 'YYYY-MM') AS end_s,
    to_char(change1_from, 'YYYY-MM') AS c1_s, to_char(change2_from, 'YYYY-MM') AS c2_s`;
  const { rows } = periodId
    ? await db.query(`SELECT ${cols} FROM membership_periods WHERE id = $1`, [periodId])
    : await db.query(`SELECT ${cols} FROM membership_periods WHERE end_date >= now() ORDER BY start_date DESC LIMIT 1`);
  const r = rows[0];
  if (!r) return null;
  const change = (amount, s) => (amount != null && s ? { amount: Number(amount), ym: ymFromStr(s) } : null);
  return {
    id: r.id, name: r.name,
    base: Number(r.monthly_amount ?? r.amount_due),
    start: ymFromStr(r.start_s), end: ymFromStr(r.end_s),
    c1: change(r.change1_amount, r.c1_s), c2: change(r.change2_amount, r.c2_s),
  };
}

// Tarif per bulan untuk satu unit pada bulan tertentu (cermin dari iuran_due).
export function rateAt(p, unitRate, ym) {
  if (unitRate != null) return Number(unitRate);
  if (p.c2 && ymIndex(ym) >= ymIndex(p.c2.ym)) return p.c2.amount;
  if (p.c1 && ymIndex(ym) >= ymIndex(p.c1.ym)) return p.c1.amount;
  return p.base;
}
export function monthsDue(p, at = nowYM()) {
  const s = ymIndex(p.start);
  const last = Math.max(s, Math.min(ymIndex(at), ymIndex(p.end)));
  const out = [];
  for (let i = s; i <= last; i++) out.push(ymFromIndex(i));
  return out;
}
export const dueJs = (p, unitRate, at = nowYM()) => monthsDue(p, at).reduce((a, m) => a + rateAt(p, unitRate, m), 0);

export async function getRows(db, period) {
  const { rows } = await db.query(
    `SELECT bu.id, o.full_name, bu.business_name, bu.business_type, bu.unit_number,
            bu.standard_amount_due AS unit_rate,
            iuran_due($1, bu.standard_amount_due) AS due,
            COALESCE(v.paid, 0) AS paid,
            EXISTS (SELECT 1 FROM payments p WHERE p.business_unit_id = bu.id AND p.period_id = $1 AND p.status = 'pending') AS has_pending
     FROM business_units bu
     JOIN owners o ON o.id = bu.owner_id
     LEFT JOIN LATERAL (
       SELECT SUM(amount) AS paid FROM payments
       WHERE business_unit_id = bu.id AND period_id = $1 AND status = 'verified'
     ) v ON true
     ORDER BY o.full_name, bu.business_name, bu.unit_number`,
    [period.id]
  );
  const at = nowYM();
  return rows.map((r) => {
    const due = Number(r.due), paid = Number(r.paid);
    const isSpbu = String(r.business_type || '').trim().toUpperCase() === 'SPBU';
    return {
      ...r, due, paid,
      monthly: rateAt(period, r.unit_rate, at),
      shortfall: Math.max(due - paid, 0),
      status: paid >= due ? 'Lunas' : 'Belum lunas',
      spbu: isSpbu ? (r.unit_number || '(nomor belum ada)') : 'Bukan SPBU',
      note: paid >= due ? '' : (r.has_pending ? 'Ada bukti transfer menunggu dicek' : (paid > 0 ? 'Baru membayar sebagian' : '')),
    };
  });
}

const fmtTanggal = (d) => d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' });
const monthDate = (ym) => new Date(Date.UTC(ym.y, ym.m - 1, 1));
const fill = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
const line = { style: 'thin', color: { argb: 'FFE3E6EF' } };

export async function buildWorkbook(period, rows, actorName) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Portal Hiswana Migas DPC Surabaya';
  wb.created = new Date();
  const at = nowYM();
  const nMonths = monthsDue(period, at).length;

  // ===== Lembar 1: Laporan Iuran =====
  const ws = wb.addWorksheet(SHEET, { views: [{ state: 'frozen', xSplit: 2, ySplit: HEADER_ROW }] });
  [5, 30, 16, 34, 16, 20, 17, 17, 30, 20, 36, 38, 18].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  ws.getColumn(12).hidden = true;
  ws.getColumn(13).hidden = true;

  const lunas = rows.filter((r) => r.status === 'Lunas').length;
  ws.mergeCells('A1:K1');
  ws.getCell('A1').value = `Laporan ${period.name} - Hiswana Migas DPC Surabaya`;
  ws.getCell('A1').font = { size: 16, bold: true, color: { argb: 'FF1B2133' } };
  ws.getRow(1).height = 26;
  ws.mergeCells('A2:K2');
  ws.getCell('A2').value = `Diunduh ${fmtTanggal(new Date())}${actorName ? ` oleh ${actorName}` : ''}. Iuran dihitung sampai ${ymLabel(at)} (${nMonths} bulan). ${lunas} dari ${rows.length} unit usaha sudah lunas.`;
  ws.getCell('A2').font = { size: 11, color: { argb: 'FF656D80' } };
  ws.mergeCells('A3:K3');
  ws.getCell('A3').value = 'Perlu koreksi? Ubah kolom Status (kuning) pada baris yang berbeda dan isi Catatan koreksi. Tarif iuran diubah di lembar "Tarif Iuran". Lalu unggah file ini di menu Laporan iuran. Kolom lain jangan diubah.';
  ws.getCell('A3').font = { size: 11, color: { argb: 'FF7A5200' } };
  ws.getCell('A3').fill = fill('FFFFF6E0');
  ws.getCell('A3').alignment = { vertical: 'middle', wrapText: true };
  ws.getRow(3).height = 32;

  const head = ws.getRow(HEADER_ROW);
  HEADERS.forEach((h, i) => { head.getCell(i + 1).value = h; });
  head.height = 34;
  head.eachCell({ includeEmpty: false }, (c, col) => {
    const editable = col === 10 || col === 11;
    c.font = { bold: true, color: { argb: editable ? 'FF4A3600' : 'FFFFFFFF' } };
    c.fill = fill(editable ? 'FFFFD966' : 'FF355FF7');
    c.alignment = { vertical: 'middle', horizontal: col >= 5 && col <= 8 ? 'right' : 'left', wrapText: true };
  });

  rows.forEach((r, i) => {
    const row = ws.getRow(FIRST_ROW + i);
    row.values = [i + 1, r.full_name, r.spbu, r.business_name, r.monthly, r.due, r.paid, r.shortfall, r.note, r.status, '', r.id, r.status];
    row.height = 20;
    for (let c = 1; c <= 11; c++) {
      const cell = row.getCell(c);
      cell.border = { top: line, bottom: line, left: line, right: line };
      cell.alignment = { vertical: 'middle', horizontal: c === 1 ? 'center' : (c >= 5 && c <= 8 ? 'right' : 'left'), indent: c >= 5 && c <= 8 ? 1 : 0 };
    }
    for (let c = 5; c <= 8; c++) row.getCell(c).numFmt = '#,##0';
    if (r.shortfall > 0) row.getCell(8).font = { bold: true, color: { argb: 'FFBB2020' } };
    row.getCell(9).font = { color: { argb: 'FF8A5A00' } };
    for (const c of [10, 11]) row.getCell(c).fill = fill('FFFFF9DB');
    row.getCell(10).font = { bold: true };
    row.getCell(10).alignment = { vertical: 'middle', horizontal: 'center' };
    row.getCell(10).dataValidation = {
      type: 'list', allowBlank: false, formulae: ['"Lunas,Belum lunas"'],
      showErrorMessage: true, errorTitle: 'Pilihan tidak valid', error: 'Pilih Lunas atau Belum lunas dari daftar.',
    };
  });

  const last = FIRST_ROW + rows.length - 1;
  // Warna status mengikuti isi sel, jadi berubah sendiri saat admin mengganti pilihan.
  ws.addConditionalFormatting({
    ref: `J${FIRST_ROW}:J${last}`,
    rules: [
      { type: 'cellIs', operator: 'equal', formulae: ['"Lunas"'], style: { font: { bold: true, color: { argb: 'FF157F3C' } }, fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFE9F9EE' } } } },
      { type: 'cellIs', operator: 'equal', formulae: ['"Belum lunas"'], style: { font: { bold: true, color: { argb: 'FFBB2020' } }, fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFDEEEE' } } } },
    ],
  });

  const tot = ws.getRow(last + 2);
  tot.getCell(2).value = 'Total';
  for (const [col, letter, key] of [[6, 'F', 'due'], [7, 'G', 'paid'], [8, 'H', 'shortfall']]) {
    tot.getCell(col).value = { formula: `SUM(${letter}${FIRST_ROW}:${letter}${last})`, result: rows.reduce((a, r) => a + r[key], 0) };
    tot.getCell(col).numFmt = '#,##0';
    tot.getCell(col).font = { bold: true };
    tot.getCell(col).alignment = { horizontal: 'right', indent: 1 };
  }
  tot.getCell(2).font = { bold: true };

  ws.autoFilter = { from: { row: HEADER_ROW, column: 1 }, to: { row: last, column: 11 } };
  ws.pageSetup = { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: `${HEADER_ROW}:${HEADER_ROW}` };

  // ===== Lembar 2: Tarif Iuran =====
  const rs = wb.addWorksheet(RATE_SHEET);
  rs.getColumn(1).width = 26; rs.getColumn(2).width = 26; rs.getColumn(3).width = 26; rs.getColumn(4).width = 60;
  rs.getCell('A1').value = `Tarif iuran per bulan - ${period.name}`;
  rs.getCell('A1').font = { size: 16, bold: true };
  rs.getCell('A2').value = 'Isi hanya kalau ada perubahan tarif. Kosongkan baris yang tidak dipakai.';
  rs.getCell('A2').font = { color: { argb: 'FF656D80' } };
  ['', 'Nominal per bulan (Rp)', 'Berlaku mulai bulan'].forEach((h, i) => {
    const c = rs.getCell(4, i + 1);
    c.value = h;
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = fill('FF355FF7');
    c.alignment = { vertical: 'middle', horizontal: i === 1 ? 'right' : 'left', indent: i === 1 ? 1 : 0 };
  });
  rs.getRow(4).height = 26;
  const put = (r, label, ch, editable) => {
    rs.getCell(r, 1).value = label;
    rs.getCell(r, 1).font = { bold: true };
    rs.getCell(r, 2).value = ch ? ch.amount : null;
    rs.getCell(r, 3).value = ch ? monthDate(ch.ym) : null;
    rs.getCell(r, 2).numFmt = '#,##0';
    rs.getCell(r, 3).numFmt = 'mmmm yyyy';
    rs.getCell(r, 2).alignment = { horizontal: 'right', indent: 1 };
    rs.getCell(r, 3).alignment = { horizontal: 'left' };
    for (let c = 1; c <= 3; c++) {
      rs.getCell(r, c).border = { top: line, bottom: line, left: line, right: line };
      if (editable && c > 1) rs.getCell(r, c).fill = fill('FFFFF9DB');
    }
    rs.getRow(r).height = 24;
  };
  put(5, 'Tarif awal', { amount: period.base, ym: period.start }, false);
  put(6, 'Perubahan 1', period.c1, true);
  put(7, 'Perubahan 2', period.c2, true);
  for (const r of [6, 7]) {
    rs.getCell(r, 2).dataValidation = { type: 'decimal', operator: 'greaterThanOrEqual', formulae: [0], allowBlank: true, showErrorMessage: true, errorTitle: 'Nominal tidak valid', error: 'Isi angka rupiah tanpa titik, misalnya 150000.' };
    rs.getCell(r, 3).dataValidation = { type: 'date', operator: 'greaterThan', formulae: [new Date(Date.UTC(2000, 0, 1))], allowBlank: true, showErrorMessage: true, errorTitle: 'Bulan tidak valid', error: 'Isi tanggal, misalnya 1/3/2027 untuk Maret 2027.' };
  }
  [
    'Contoh: Perubahan 1 = 150000, mulai Maret 2027 (ketik 1/3/2027).',
    'Nominal baru berlaku untuk semua unit mulai bulan yang diisi, dan dihitung ulang sejak bulan itu.',
    'Unit yang punya tarif khusus tetap memakai tarif khususnya.',
    'Setelah diunggah, status Lunas dan Kurang bayar di seluruh portal ikut tarif baru. Pratinjau menampilkan dampaknya sebelum diterapkan.',
  ].forEach((t, i) => { const c = rs.getCell(9 + i, 1); c.value = t; c.font = { color: { argb: 'FF656D80' } }; });

  // ===== Lembar 3: Cara pakai =====
  const help = wb.addWorksheet('Cara pakai');
  help.getColumn(1).width = 115;
  const lines = [
    ['Cara memakai laporan ini', true],
    ['', false],
    ['1. Lihat status: lembar "Laporan Iuran" berisi semua unit usaha. Kolom Kurang bayar menunjukkan sisa yang harus dibayar sampai bulan ini.', false],
    ['2. Koreksi status (misalnya bayar tunai): pada kolom Status (kuning), ganti Belum lunas menjadi Lunas, atau sebaliknya. Lalu isi Catatan koreksi (wajib).', false],
    ['      Baris yang statusnya tidak diubah tidak akan disentuh.', false],
    ['3. Ubah tarif iuran: buka lembar "Tarif Iuran", isi Perubahan 1 (dan Perubahan 2 kalau ada) berikut bulan mulai berlakunya.', false],
    ['4. Simpan file (tetap .xlsx), buka menu Laporan iuran di portal, lalu unggah file ini.', false],
    ['5. Periksa pratinjau perubahan, lalu tekan Terapkan. Semua perubahan tercatat di Riwayat perubahan.', false],
    ['', false],
    ['Yang perlu diperhatikan', true],
    ['- Jangan menghapus atau menggeser kolom, dan jangan mengubah kolom selain yang berwarna kuning.', false],
    ['- Kalau data sudah berubah di portal setelah file ini diunduh, bagian yang bersangkutan tidak diterapkan. Unduh ulang laporan terbaru.', false],
    ['- Lunas mencatat pembayaran manual sebesar kekurangannya. Belum lunas membatalkan pembayaran yang sudah terverifikasi (datanya tidak dihapus).', false],
  ];
  lines.forEach(([t, bold], i) => {
    const c = help.getCell(`A${i + 1}`);
    c.value = t; c.font = { bold, size: bold ? 14 : 11 }; c.alignment = { wrapText: true, vertical: 'top' };
  });

  const meta = wb.addWorksheet('meta', { state: 'veryHidden' });
  meta.getCell('A1').value = 'periodId'; meta.getCell('B1').value = period.id;
  meta.getCell('A2').value = 'rates';
  meta.getCell('B2').value = JSON.stringify(ratesKey(period));
  meta.getCell('A3').value = 'version'; meta.getCell('B3').value = VERSION;
  return wb;
}

const ratesKey = (p) => ({
  c1: p.c1 ? { a: p.c1.amount, m: ymKey(p.c1.ym) } : null,
  c2: p.c2 ? { a: p.c2.amount, m: ymKey(p.c2.ym) } : null,
});

// ---------- membaca file unggahan ----------
const cellText = (c) => (c && c.text != null ? String(c.text).trim() : '');

function parseAmount(v) {
  if (v == null || v === '') return { blank: true };
  if (typeof v === 'number') return Number.isFinite(v) ? { value: Math.round(v) } : { invalid: true };
  const digits = String(v).replace(/[^\d]/g, '');
  return digits && /^[\sRrPp.,\d]+$/.test(String(v)) ? { value: Number(digits) } : { invalid: true };
}
function parseMonth(v) {
  if (v == null || v === '') return { blank: true };
  if (v instanceof Date && !isNaN(v)) return { value: { y: v.getUTCFullYear(), m: v.getUTCMonth() + 1 } };
  const s = String(v).trim().toLowerCase();
  let m = /^(\d{4})[-/](\d{1,2})/.exec(s);
  if (m) return { value: { y: +m[1], m: +m[2] } };
  m = /^(?:\d{1,2}[-/])?(\d{1,2})[-/](\d{4})$/.exec(s);
  if (m) return { value: { y: +m[2], m: +m[1] } };
  m = /^([a-z]+)\s+(\d{4})$/.exec(s);
  if (m) {
    const idx = MONTHS_ID.findIndex((n) => n.toLowerCase().startsWith(m[1].slice(0, 3)));
    if (idx >= 0) return { value: { y: +m[2], m: idx + 1 } };
  }
  return { invalid: true };
}
const rawOf = (c) => { const v = c ? c.value : null; return v && typeof v === 'object' && !(v instanceof Date) && 'result' in v ? v.result : v; };

export async function parseUpload(buffer) {
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(buffer); } catch { throw new Error('File tidak bisa dibaca. Pastikan file berformat Excel (.xlsx) hasil unduhan dari portal.'); }
  const ws = wb.getWorksheet(SHEET);
  const meta = wb.getWorksheet('meta');
  const periodId = meta ? cellText(meta.getCell('B1')) : '';
  if (!ws || !UUID_RE.test(periodId) || cellText(ws.getCell(HEADER_ROW, 12)) !== HEADERS[11]) {
    throw new Error('File ini bukan laporan hasil unduhan portal, atau kolomnya sudah diubah. Unduh laporan baru lalu isi kolom kuningnya.');
  }
  if (cellText(meta.getCell('B3')) !== VERSION) {
    throw new Error('File ini dari versi laporan yang lama. Unduh laporan baru, lalu isi kembali koreksinya.');
  }
  let baseRates = null;
  try { baseRates = JSON.parse(cellText(meta.getCell('B2'))); } catch { /* biarkan null */ }

  const items = [];
  for (let r = FIRST_ROW; r <= ws.rowCount; r++) {
    const unitId = cellText(ws.getCell(r, 12));
    if (!UUID_RE.test(unitId)) continue;
    items.push({ row: r, unitId, baseline: cellText(ws.getCell(r, 13)), target: cellText(ws.getCell(r, 10)), note: cellText(ws.getCell(r, 11)) });
  }

  const rs = wb.getWorksheet(RATE_SHEET);
  const rates = rs ? {
    c1: { amount: parseAmount(rawOf(rs.getCell('B6'))), from: parseMonth(rawOf(rs.getCell('C6'))) },
    c2: { amount: parseAmount(rawOf(rs.getCell('B7'))), from: parseMonth(rawOf(rs.getCell('C7'))) },
  } : null;
  return { periodId, items, rates, baseRates };
}

// ---------- perubahan tarif ----------
function planRates(period, parsed, rows) {
  if (!parsed.rates) return null;
  const out = {};
  for (const k of ['c1', 'c2']) {
    const a = parsed.rates[k].amount, f = parsed.rates[k].from;
    if (a.invalid || f.invalid) return { state: 'error', message: `Perubahan ${k === 'c1' ? 1 : 2}: nominal atau bulan tidak bisa dibaca. Isi angka rupiah (misal 150000) dan tanggal (misal 1/3/2027).` };
    if (a.blank !== f.blank) return { state: 'error', message: `Perubahan ${k === 'c1' ? 1 : 2}: nominal dan bulan mulai harus diisi keduanya, atau dikosongkan keduanya.` };
    out[k] = a.blank ? null : { amount: a.value, ym: f.value };
  }
  const sheet = ratesKey({ c1: out.c1, c2: out.c2 });
  const now = ratesKey(period);
  if (JSON.stringify(sheet) === JSON.stringify(parsed.baseRates)) return null; // tidak diubah admin
  if (JSON.stringify(now) !== JSON.stringify(parsed.baseRates)) return { state: 'error', message: 'Tarif iuran sudah diubah di portal sejak file ini diunduh. Unduh laporan terbaru.' };

  const { c1, c2 } = out;
  const bad = (message) => ({ state: 'error', message });
  if (c2 && !c1) return bad('Isi Perubahan 1 dulu sebelum Perubahan 2.');
  for (const [n, c] of [[1, c1], [2, c2]]) {
    if (!c) continue;
    if (c.amount < 0 || c.amount > 100000000) return bad(`Perubahan ${n}: nominal harus antara 0 dan 100.000.000.`);
    if (c.ym.m < 1 || c.ym.m > 12) return bad(`Perubahan ${n}: bulan tidak valid.`);
    if (ymIndex(c.ym) < ymIndex(period.start) || ymIndex(c.ym) > ymIndex(period.end)) return bad(`Perubahan ${n}: bulan mulai harus di dalam periode (${ymLabel(period.start)} sampai ${ymLabel(period.end)}).`);
  }
  if (c1 && c2 && ymIndex(c2.ym) <= ymIndex(c1.ym)) return bad('Bulan mulai Perubahan 2 harus setelah Perubahan 1.');

  const next = { ...period, c1, c2 };
  let toKurang = 0, toLunas = 0;
  for (const r of rows) {
    const was = r.status === 'Lunas';
    const will = r.paid >= dueJs(next, r.unit_rate);
    if (was && !will) toKurang++;
    if (!was && will) toLunas++;
  }
  const fmt = (c) => (c ? `Rp${c.amount.toLocaleString('id-ID')} mulai ${ymLabel(c.ym)}` : '(tidak ada)');
  return { state: 'ok', next: { c1, c2 }, from: { c1: fmt(period.c1), c2: fmt(period.c2) }, to: { c1: fmt(c1), c2: fmt(c2) }, impact: { toKurang, toLunas } };
}

// Cocokkan isian admin dengan kondisi terkini. Tidak mengubah apa pun.
export async function planChanges(db, parsed) {
  const period = await getPeriod(db, parsed.periodId);
  if (!period) throw new Error('Periode iuran pada file tidak ditemukan.');
  const rows = await getRows(db, period);
  const current = new Map(rows.map((r) => [r.id, r]));

  const changes = [];
  let untouched = 0;
  for (const it of parsed.items) {
    const cur = current.get(it.unitId);
    const target = STATUSES.find((s) => s.toLowerCase() === it.target.toLowerCase());
    const changed = it.target && (!target || target !== it.baseline);
    if (!changed && !it.note) { untouched++; continue; }
    if (!changed && it.note) { changes.push({ row: it.row, unitId: it.unitId, note: it.note, owner: cur?.full_name, business: cur?.business_name, unitNumber: cur?.spbu, state: 'skip', message: 'Ada catatan tetapi status tidak diubah, jadi dilewati.' }); continue; }
    const base = { row: it.row, unitId: it.unitId, note: it.note, target: it.target };
    if (!cur) { changes.push({ ...base, state: 'error', message: 'Unit usaha tidak ditemukan di portal.' }); continue; }
    const info = { ...base, owner: cur.full_name, business: cur.business_name, unitNumber: cur.spbu, from: cur.status, due: cur.due, paid: cur.paid };
    if (!target) { changes.push({ ...info, state: 'error', message: 'Kolom Status hanya boleh Lunas atau Belum lunas.' }); continue; }
    info.to = target;
    if (it.note.length < 3) { changes.push({ ...info, state: 'error', message: 'Catatan koreksi wajib diisi (minimal 3 huruf).' }); continue; }
    if (it.note.length > 300) { changes.push({ ...info, state: 'error', message: 'Catatan koreksi maksimal 300 karakter.' }); continue; }
    if (it.baseline && it.baseline !== cur.status) { changes.push({ ...info, state: 'error', message: `Status sudah berubah sejak file diunduh (sekarang: ${cur.status}). Unduh laporan terbaru.` }); continue; }
    if (target === cur.status) { changes.push({ ...info, state: 'skip', message: `Sudah berstatus ${cur.status}.` }); continue; }
    if (target === 'Belum lunas' && cur.paid <= 0) { changes.push({ ...info, state: 'skip', message: 'Belum ada pembayaran terverifikasi.' }); continue; }
    changes.push({ ...info, state: 'ok' });
  }
  return { period, changes, untouched, rate: planRates(period, parsed, rows) };
}

// Terapkan semua perubahan valid dalam satu transaksi dan catat ke riwayat (audit_logs).
export async function applyChanges(parsed, actorId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SELECT pg_advisory_xact_lock(hashtext('laporan-import'))`);
    const { period, changes, rate } = await planChanges(client, parsed);
    const batch = (await client.query('SELECT gen_random_uuid() AS id')).rows[0].id;
    let applied = 0, rateApplied = false;

    if (rate && rate.state === 'ok') {
      const { c1, c2 } = rate.next;
      await client.query(
        `UPDATE membership_periods SET change1_amount = $2, change1_from = $3, change2_amount = $4, change2_from = $5, monthly_amount = COALESCE(monthly_amount, amount_due) WHERE id = $1`,
        [period.id, c1 ? c1.amount : null, c1 ? `${ymKey(c1.ym)}-01` : null, c2 ? c2.amount : null, c2 ? `${ymKey(c2.ym)}-01` : null]
      );
      await client.query(
        `INSERT INTO audit_logs (actor_id, action, entity, entity_id, old_value, new_value, note, batch_id)
         VALUES ($1, 'rate_changed', 'membership_periods', $2, $3, $4, $5, $6)`,
        [actorId, period.id, JSON.stringify(rate.from), JSON.stringify(rate.to), `Tarif iuran ${period.name} diubah`, batch]
      );
      rateApplied = true;
    }

    for (const c of changes) {
      if (c.state !== 'ok') continue;
      await client.query(
        `UPDATE payments SET status = 'cancelled', reject_reason = $3
         WHERE business_unit_id = $1 AND period_id = $2 AND status IN ('awaiting','pending')`,
        [c.unitId, period.id, 'Diganti koreksi manual admin']
      );
      let entityId, dueNow = c.due;
      if (c.to === 'Lunas') {
        // Hitung ulang kekurangan setelah tarif (kalau berubah) supaya unit benar-benar lunas.
        dueNow = Number((await client.query(
          `SELECT iuran_due($1, standard_amount_due) AS due FROM business_units WHERE id = $2`, [period.id, c.unitId]
        )).rows[0].due);
        const ins = await client.query(
          `INSERT INTO payments (business_unit_id, period_id, amount, method, status, verified_by, verified_at, unique_code)
           VALUES ($1, $2, $3, 'manual_admin', 'verified', $4, now(), 0) RETURNING id`,
          [c.unitId, period.id, Math.max(0, dueNow - c.paid), actorId]
        );
        entityId = ins.rows[0].id;
      } else {
        const up = await client.query(
          `UPDATE payments SET status = 'cancelled', reject_reason = $3
           WHERE business_unit_id = $1 AND period_id = $2 AND status = 'verified' RETURNING id`,
          [c.unitId, period.id, `Dikoreksi admin: ${c.note}`]
        );
        entityId = up.rows[0]?.id || c.unitId;
      }
      await client.query(
        `INSERT INTO audit_logs (actor_id, action, entity, entity_id, unit_id, old_value, new_value, note, batch_id)
         VALUES ($1, $2, 'payments', $3, $4, $5, $6, $7, $8)`,
        [actorId, c.to === 'Lunas' ? 'report_set_lunas' : 'report_set_belum_lunas', entityId, c.unitId,
         JSON.stringify({ status: c.from, paid: c.paid, period: period.name }),
         JSON.stringify({ status: c.to, paid: c.to === 'Lunas' ? dueNow : 0, period: period.name }),
         c.note, batch]
      );
      applied++;
    }
    await client.query('COMMIT');
    return { applied, rateApplied, batchId: batch, period, changes, rate };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
