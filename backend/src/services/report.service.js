import ExcelJS from 'exceljs';
import { pool } from '../config/db.js';

// Laporan iuran per unit usaha (Excel) + pembacaan kembali file yang sudah dikoreksi.
// Iuran dihitung PER BULAN: tarif awal, lalu sampai dua perubahan (nominal baru + bulan mulai berlaku).
// Aturan 'seharusnya sudah dibayar sampai bulan ini' ada di fungsi SQL iuran_due() (lihat db/migrate.js);
// versi JS di bawah hanya untuk tampilan dan simulasi dampak, dan diuji sama dengan SQL.

export const SHEET = 'Laporan Iuran';
const VERSION = 'v3';
const HEADERS = ['No', 'Nama pemilik', 'No. SPBU', 'Nama usaha', 'Iuran per bulan (Rp)', 'Perubahan 1 (Rp/bulan)', 'Mulai bulan', 'Perubahan 2 (Rp/bulan)', 'Mulai bulan', 'Seharusnya sampai bulan ini (Rp)', 'Sudah dibayar (Rp)', 'Kurang bayar (Rp)', 'Keterangan', 'Status (ubah jika perlu)', 'Catatan koreksi', 'ID Unit (jangan diubah)', 'Status saat diunduh', 'Tarif saat diunduh'];
const C = { owner: 2, spbu: 3, biz: 4, monthly: 5, a1: 6, m1: 7, a2: 8, m2: 9, due: 10, paid: 11, short: 12, note: 13, status: 14, catatan: 15, id: 16, baseStatus: 17, baseRates: 18 };
const LASTVIS = 15;
const HEADER_ROW = 4;
const FIRST_ROW = 5;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUSES = ['Lunas', 'Belum lunas'];
const MONTHS_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const COL = (n) => { let t = '', x = n; while (x > 0) { t = String.fromCharCode(65 + ((x - 1) % 26)) + t; x = Math.floor((x - 1) / 26); } return t; };

// ---------- bulan (YM = { y, m } dengan m 1..12) ----------
const ymIndex = (ym) => ym.y * 12 + (ym.m - 1);
const ymFromIndex = (i) => ({ y: Math.floor(i / 12), m: (i % 12) + 1 });
const ymKey = (ym) => (ym ? `${ym.y}-${String(ym.m).padStart(2, '0')}` : null);
const ymLabel = (ym) => (ym ? `${MONTHS_ID[ym.m - 1]} ${ym.y}` : '');
const ymFromStr = (s) => (s ? { y: Number(s.slice(0, 4)), m: Number(s.slice(5, 7)) } : null);
export const nowYM = () => { const d = new Date(Date.now() + 7 * 3600 * 1000); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1 }; };

export async function getPeriod(db, periodId) {
  const cols = `id, name, amount_due, to_char(start_date, 'YYYY-MM') AS start_s, to_char(end_date, 'YYYY-MM') AS end_s`;
  const { rows } = periodId
    ? await db.query(`SELECT ${cols} FROM membership_periods WHERE id = $1`, [periodId])
    : await db.query(`SELECT ${cols} FROM membership_periods WHERE end_date >= now() ORDER BY start_date DESC LIMIT 1`);
  const r = rows[0];
  if (!r) return null;
  return { id: r.id, name: r.name, yearly: Number(r.amount_due), start: ymFromStr(r.start_s), end: ymFromStr(r.end_s) };
}

// Tarif per bulan satu unit pada bulan tertentu (cermin dari iuran_due di SQL).
// unit = { yearly: total setahun unit atau null, c1: {amount, ym}|null, c2: {amount, ym}|null }
export function rateAt(p, unit, ym) {
  if (unit.c2 && ymIndex(ym) >= ymIndex(unit.c2.ym)) return unit.c2.amount;
  if (unit.c1 && ymIndex(ym) >= ymIndex(unit.c1.ym)) return unit.c1.amount;
  return Math.round((unit.yearly ?? p.yearly) / 12);
}
export function monthsDue(p, at = nowYM()) {
  const s = ymIndex(p.start);
  const last = Math.max(s, Math.min(ymIndex(at), ymIndex(p.end)));
  const out = [];
  for (let i = s; i <= last; i++) out.push(ymFromIndex(i));
  return out;
}
export const dueJs = (p, unit, at = nowYM()) => monthsDue(p, at).reduce((a, m) => a + rateAt(p, unit, m), 0);

const ratesOfRow = (r) => ({
  c1: r.rate1_amount != null && r.r1_s ? { amount: Number(r.rate1_amount), ym: ymFromStr(r.r1_s) } : null,
  c2: r.rate2_amount != null && r.r2_s ? { amount: Number(r.rate2_amount), ym: ymFromStr(r.r2_s) } : null,
});
const ratesKey = (c) => ({
  a1: c.c1 ? c.c1.amount : null, m1: c.c1 ? ymKey(c.c1.ym) : null,
  a2: c.c2 ? c.c2.amount : null, m2: c.c2 ? ymKey(c.c2.ym) : null,
});
const rateText = (c) => (c ? `Rp${c.amount.toLocaleString('id-ID')} mulai ${ymLabel(c.ym)}` : '(tidak ada)');
// Nama pemilik yang isinya cuma angka (kode SPBU hasil impor) bukan nama orang.
const isRealName = (n) => !!n && /[A-Za-z]/.test(n);

export async function getRows(db, period) {
  const { rows } = await db.query(
    `SELECT bu.id, o.full_name, bu.business_name, bu.business_type, bu.unit_number,
            bu.standard_amount_due AS unit_yearly,
            bu.rate1_amount, bu.rate2_amount,
            to_char(bu.rate1_from, 'YYYY-MM') AS r1_s, to_char(bu.rate2_from, 'YYYY-MM') AS r2_s,
            iuran_due($1, bu.id) AS due,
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
    const rates = ratesOfRow(r);
    const unit = { yearly: r.unit_yearly != null ? Number(r.unit_yearly) : null, ...rates };
    return {
      ...r, due, paid, rates, unit,
      owner: isRealName(r.full_name) ? r.full_name : '(nama belum diisi)',
      ownerKnown: isRealName(r.full_name),
      monthly: rateAt(period, unit, at),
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

  const ws = wb.addWorksheet(SHEET, { views: [{ state: 'frozen', xSplit: 2, ySplit: HEADER_ROW }] });
  [5, 28, 15, 34, 19, 19, 15, 19, 15, 22, 19, 19, 30, 20, 36, 38, 18, 40].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  for (const c of [C.id, C.baseStatus, C.baseRates]) ws.getColumn(c).hidden = true;

  const lunas = rows.filter((r) => r.status === 'Lunas').length;
  const L = COL(LASTVIS);
  ws.mergeCells(`A1:${L}1`);
  ws.getCell('A1').value = `Laporan ${period.name} - Hiswana Migas DPC Surabaya`;
  ws.getCell('A1').font = { size: 16, bold: true, color: { argb: 'FF1B2133' } };
  ws.getRow(1).height = 26;
  ws.mergeCells(`A2:${L}2`);
  ws.getCell('A2').value = `Diunduh ${fmtTanggal(new Date())}${actorName ? ` oleh ${actorName}` : ''}. Iuran dihitung sampai ${ymLabel(at)} (${nMonths} bulan). ${lunas} dari ${rows.length} unit usaha sudah lunas.`;
  ws.getCell('A2').font = { size: 11, color: { argb: 'FF656D80' } };
  ws.mergeCells(`A3:${L}3`);
  ws.getCell('A3').value = 'Kolom kuning boleh diubah: Perubahan 1 dan 2 (nominal baru per bulan + bulan mulai berlaku), Status, dan Catatan koreksi. Kolom lain jangan diubah. Setelah disimpan, unggah file ini di menu Laporan iuran.';
  ws.getCell('A3').font = { size: 11, color: { argb: 'FF7A5200' } };
  ws.getCell('A3').fill = fill('FFFFF6E0');
  ws.getCell('A3').alignment = { vertical: 'middle', wrapText: true };
  ws.getRow(3).height = 32;

  const editableCol = (c) => [C.a1, C.m1, C.a2, C.m2, C.status, C.catatan].includes(c);
  const numCol = (c) => [C.monthly, C.a1, C.a2, C.due, C.paid, C.short].includes(c);
  const head = ws.getRow(HEADER_ROW);
  HEADERS.forEach((h, i) => { head.getCell(i + 1).value = h; });
  head.height = 44;
  head.eachCell({ includeEmpty: false }, (cell, col) => {
    if (col > LASTVIS) return;
    cell.font = { bold: true, color: { argb: editableCol(col) ? 'FF4A3600' : 'FFFFFFFF' } };
    cell.fill = fill(editableCol(col) ? 'FFFFD966' : 'FF355FF7');
    cell.alignment = { vertical: 'middle', horizontal: numCol(col) ? 'right' : ([C.m1, C.m2, C.status].includes(col) ? 'center' : 'left'), wrapText: true, indent: numCol(col) ? 1 : 0 };
  });

  rows.forEach((r, i) => {
    const row = ws.getRow(FIRST_ROW + i);
    row.getCell(1).value = i + 1;
    row.getCell(C.owner).value = r.owner;
    row.getCell(C.spbu).value = r.spbu;
    row.getCell(C.biz).value = r.business_name;
    row.getCell(C.monthly).value = r.monthly;
    row.getCell(C.a1).value = r.rates.c1 ? r.rates.c1.amount : null;
    row.getCell(C.m1).value = r.rates.c1 ? monthDate(r.rates.c1.ym) : null;
    row.getCell(C.a2).value = r.rates.c2 ? r.rates.c2.amount : null;
    row.getCell(C.m2).value = r.rates.c2 ? monthDate(r.rates.c2.ym) : null;
    row.getCell(C.due).value = r.due;
    row.getCell(C.paid).value = r.paid;
    row.getCell(C.short).value = r.shortfall;
    row.getCell(C.note).value = r.note;
    row.getCell(C.status).value = r.status;
    row.getCell(C.id).value = r.id;
    row.getCell(C.baseStatus).value = r.status;
    row.getCell(C.baseRates).value = JSON.stringify(ratesKey(r.rates));
    row.height = 20;
    for (let c = 1; c <= LASTVIS; c++) {
      const cell = row.getCell(c);
      cell.border = { top: line, bottom: line, left: line, right: line };
      cell.alignment = { vertical: 'middle', horizontal: c === 1 || c === C.status || c === C.m1 || c === C.m2 ? 'center' : (numCol(c) ? 'right' : 'left'), indent: numCol(c) ? 1 : 0 };
      if (editableCol(c)) cell.fill = fill('FFFFF9DB');
    }
    for (const c of [C.monthly, C.a1, C.a2, C.due, C.paid, C.short]) row.getCell(c).numFmt = '#,##0';
    for (const c of [C.m1, C.m2]) row.getCell(c).numFmt = 'mmm yyyy';
    if (!r.ownerKnown) row.getCell(C.owner).font = { italic: true, color: { argb: 'FF99A0B3' } };
    if (r.shortfall > 0) row.getCell(C.short).font = { bold: true, color: { argb: 'FFBB2020' } };
    row.getCell(C.note).font = { color: { argb: 'FF8A5A00' } };
    row.getCell(C.status).font = { bold: true };
    row.getCell(C.status).dataValidation = {
      type: 'list', allowBlank: false, formulae: ['"Lunas,Belum lunas"'],
      showErrorMessage: true, errorTitle: 'Pilihan tidak valid', error: 'Pilih Lunas atau Belum lunas dari daftar.',
    };
    for (const c of [C.a1, C.a2]) row.getCell(c).dataValidation = { type: 'decimal', operator: 'greaterThanOrEqual', formulae: [0], allowBlank: true, showErrorMessage: true, errorTitle: 'Nominal tidak valid', error: 'Isi angka rupiah per bulan tanpa titik, misalnya 150000.' };
    for (const c of [C.m1, C.m2]) row.getCell(c).dataValidation = { type: 'date', operator: 'greaterThan', formulae: [new Date(Date.UTC(2000, 0, 1))], allowBlank: true, showErrorMessage: true, errorTitle: 'Bulan tidak valid', error: 'Isi tanggal, misalnya 1/3/2027 untuk Maret 2027.' };
  });

  const last = FIRST_ROW + rows.length - 1;
  const sref = `${COL(C.status)}${FIRST_ROW}:${COL(C.status)}${last}`;
  ws.addConditionalFormatting({
    ref: sref,
    rules: [
      { type: 'cellIs', operator: 'equal', formulae: ['"Lunas"'], style: { font: { bold: true, color: { argb: 'FF157F3C' } }, fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFE9F9EE' } } } },
      { type: 'cellIs', operator: 'equal', formulae: ['"Belum lunas"'], style: { font: { bold: true, color: { argb: 'FFBB2020' } }, fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFDEEEE' } } } },
    ],
  });

  const tot = ws.getRow(last + 2);
  tot.getCell(2).value = 'Total';
  tot.getCell(2).font = { bold: true };
  for (const [col, key] of [[C.due, 'due'], [C.paid, 'paid'], [C.short, 'shortfall']]) {
    const letter = COL(col);
    tot.getCell(col).value = { formula: `SUM(${letter}${FIRST_ROW}:${letter}${last})`, result: rows.reduce((a, r) => a + r[key], 0) };
    tot.getCell(col).numFmt = '#,##0';
    tot.getCell(col).font = { bold: true };
    tot.getCell(col).alignment = { horizontal: 'right', indent: 1 };
  }

  ws.autoFilter = { from: { row: HEADER_ROW, column: 1 }, to: { row: last, column: LASTVIS } };
  ws.pageSetup = { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: `${HEADER_ROW}:${HEADER_ROW}` };

  const help = wb.addWorksheet('Cara pakai');
  help.getColumn(1).width = 115;
  const lines = [
    ['Cara memakai laporan ini', true],
    ['', false],
    ['1. Lihat status: setiap baris adalah satu unit usaha. Kolom Kurang bayar menunjukkan sisa yang harus dibayar sampai bulan ini.', false],
    ['2. Koreksi status (misalnya bayar tunai): pada kolom Status (kuning) ganti Belum lunas menjadi Lunas, atau sebaliknya, lalu isi Catatan koreksi (wajib).', false],
    ['3. Tarif iuran per bulan berubah: pada baris unit yang bersangkutan isi Perubahan 1 (nominal per bulan) dan Mulai bulan (misalnya ketik 1/3/2027 untuk Maret 2027).', false],
    ['      Kalau masih ada perubahan berikutnya, isi Perubahan 2 dengan cara yang sama. Boleh memakai rumus Excel, dan boleh disalin ke bawah untuk banyak unit sekaligus.', false],
    ['      Nominal berlaku mulai bulan itu dan seterusnya, dan menggantikan tarif sebelumnya.', false],
    ['4. Simpan file (tetap .xlsx), buka menu Laporan iuran di portal, lalu unggah file ini.', false],
    ['5. Periksa pratinjau, lalu tekan Terapkan. Semua perubahan tercatat di Riwayat perubahan.', false],
    ['', false],
    ['Yang perlu diperhatikan', true],
    ['- Baris yang kolom kuningnya tidak diubah tidak akan disentuh. Jangan menghapus atau menggeser kolom, dan jangan mengubah kolom yang tidak kuning.', false],
    ['- Kalau data sebuah unit sudah berubah di portal setelah file ini diunduh, baris itu tidak diterapkan. Unduh ulang laporan terbaru.', false],
    ['- Lunas mencatat pembayaran manual sebesar kekurangannya. Belum lunas membatalkan pembayaran yang sudah terverifikasi (datanya tidak dihapus).', false],
    ['- Iuran per bulan = total iuran setahun unit dibagi 12, kecuali sudah ada perubahan tarif.', false],
  ];
  lines.forEach(([t, bold], i) => {
    const c = help.getCell(`A${i + 1}`);
    c.value = t; c.font = { bold, size: bold ? 14 : 11 }; c.alignment = { wrapText: true, vertical: 'top' };
  });

  const meta = wb.addWorksheet('meta', { state: 'veryHidden' });
  meta.getCell('A1').value = 'periodId'; meta.getCell('B1').value = period.id;
  meta.getCell('A3').value = 'version'; meta.getCell('B3').value = VERSION;
  return wb;
}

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
  if (!ws || !UUID_RE.test(periodId) || cellText(ws.getCell(HEADER_ROW, C.id)) !== HEADERS[C.id - 1]) {
    throw new Error('File ini bukan laporan hasil unduhan portal, atau kolomnya sudah diubah. Unduh laporan baru lalu isi kolom kuningnya.');
  }
  if (cellText(meta.getCell('B3')) !== VERSION) {
    throw new Error('File ini dari versi laporan yang lama. Unduh laporan baru, lalu isi kembali koreksinya.');
  }
  const items = [];
  for (let r = FIRST_ROW; r <= ws.rowCount; r++) {
    const unitId = cellText(ws.getCell(r, C.id));
    if (!UUID_RE.test(unitId)) continue;
    let baseRates = null;
    try { baseRates = JSON.parse(cellText(ws.getCell(r, C.baseRates))); } catch { /* biarkan null */ }
    items.push({
      row: r, unitId,
      baseline: cellText(ws.getCell(r, C.baseStatus)),
      target: cellText(ws.getCell(r, C.status)),
      note: cellText(ws.getCell(r, C.catatan)),
      baseRates,
      a1: parseAmount(rawOf(ws.getCell(r, C.a1))), m1: parseMonth(rawOf(ws.getCell(r, C.m1))),
      a2: parseAmount(rawOf(ws.getCell(r, C.a2))), m2: parseMonth(rawOf(ws.getCell(r, C.m2))),
    });
  }
  return { periodId, items };
}

// Baca isian Perubahan 1/2 satu baris. Mengembalikan { error } atau { rates: {c1,c2}, changed } (changed = beda dari saat diunduh).
function readRates(it, period) {
  const out = {};
  for (const [k, a, m] of [['c1', it.a1, it.m1], ['c2', it.a2, it.m2]]) {
    const n = k === 'c1' ? 1 : 2;
    if (a.invalid || m.invalid) return { error: `Perubahan ${n}: nominal atau bulan tidak bisa dibaca. Isi angka rupiah (misal 150000) dan tanggal (misal 1/3/2027).` };
    if (!!a.blank !== !!m.blank) return { error: `Perubahan ${n}: nominal dan bulan mulai harus diisi keduanya, atau dikosongkan keduanya.` };
    out[k] = a.blank ? null : { amount: a.value, ym: m.value };
  }
  const changed = JSON.stringify(ratesKey(out)) !== JSON.stringify(it.baseRates);
  if (!changed) return { rates: out, changed: false };
  const { c1, c2 } = out;
  if (c2 && !c1) return { error: 'Isi Perubahan 1 dulu sebelum Perubahan 2.' };
  for (const [n, c] of [[1, c1], [2, c2]]) {
    if (!c) continue;
    if (c.amount < 0 || c.amount > 100000000) return { error: `Perubahan ${n}: nominal harus antara 0 dan 100.000.000.` };
    if (c.ym.m < 1 || c.ym.m > 12 || ymIndex(c.ym) < ymIndex(period.start) || ymIndex(c.ym) > ymIndex(period.end)) {
      return { error: `Perubahan ${n}: bulan mulai harus di dalam periode (${ymLabel(period.start)} sampai ${ymLabel(period.end)}).` };
    }
  }
  if (c1 && c2 && ymIndex(c2.ym) <= ymIndex(c1.ym)) return { error: 'Bulan mulai Perubahan 2 harus setelah Perubahan 1.' };
  return { rates: out, changed: true };
}

// Cocokkan isian admin dengan kondisi terkini. Tidak mengubah apa pun.
export async function planChanges(db, parsed) {
  const period = await getPeriod(db, parsed.periodId);
  if (!period) throw new Error('Periode iuran pada file tidak ditemukan.');
  const rows = await getRows(db, period);
  const current = new Map(rows.map((r) => [r.id, r]));
  const at = nowYM();

  const changes = [];
  let untouched = 0;
  for (const it of parsed.items) {
    const cur = current.get(it.unitId);
    const target = STATUSES.find((x) => x.toLowerCase() === it.target.toLowerCase());
    const statusChanged = !!it.target && (!target || target !== it.baseline);
    const rr = readRates(it, period);
    const rateChanged = !!rr.error || rr.changed;
    if (!statusChanged && !rateChanged && !it.note) { untouched++; continue; }

    const e = { row: it.row, unitId: it.unitId, note: it.note, owner: cur?.owner, business: cur?.business_name, unitNumber: cur?.spbu };
    if (!cur) { changes.push({ ...e, state: 'error', message: 'Unit usaha tidak ditemukan di portal.' }); continue; }
    e.from = cur.status; e.due = cur.due; e.paid = cur.paid;
    const err = (message) => changes.push({ ...e, state: 'error', message });

    if (rr.error) { err(rr.error); continue; }
    if (statusChanged) {
      if (!target) { err('Kolom Status hanya boleh Lunas atau Belum lunas.'); continue; }
      if (it.note.length < 3) { err('Catatan koreksi wajib diisi (minimal 3 huruf).'); continue; }
      if (it.note.length > 300) { err('Catatan koreksi maksimal 300 karakter.'); continue; }
      if (it.baseline && it.baseline !== cur.status) { err(`Status sudah berubah sejak file diunduh (sekarang: ${cur.status}). Unduh laporan terbaru.`); continue; }
    }
    if (rateChanged && JSON.stringify(ratesKey(cur.rates)) !== JSON.stringify(it.baseRates)) { err('Tarif unit ini sudah diubah di portal sejak file diunduh. Unduh laporan terbaru.'); continue; }

    if (rateChanged) {
      e.rate = { next: rr.rates, from: `Perubahan 1: ${rateText(cur.rates.c1)}. Perubahan 2: ${rateText(cur.rates.c2)}`, to: `Perubahan 1: ${rateText(rr.rates.c1)}. Perubahan 2: ${rateText(rr.rates.c2)}` };
      const newDue = dueJs(period, { yearly: cur.unit.yearly, ...rr.rates }, at);
      e.rate.dueAfter = newDue;
      e.rate.statusAfter = cur.paid >= newDue ? 'Lunas' : 'Belum lunas';
    }
    if (statusChanged) {
      e.to = target;
      if (target === cur.status) { if (!e.rate) { changes.push({ ...e, state: 'skip', message: `Sudah berstatus ${cur.status}.` }); continue; } }
      else if (target === 'Belum lunas' && cur.paid <= 0) { if (!e.rate) { changes.push({ ...e, state: 'skip', message: 'Belum ada pembayaran terverifikasi.' }); continue; } }
      else e.statusChange = true;
    } else if (!rateChanged) {
      changes.push({ ...e, state: 'skip', message: 'Ada catatan tetapi tidak ada yang diubah, jadi dilewati.' }); continue;
    }
    changes.push({ ...e, state: 'ok' });
  }
  return { period, changes, untouched };
}

// Terapkan semua perubahan valid dalam satu transaksi dan catat ke riwayat (audit_logs).
export async function applyChanges(parsed, actorId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SELECT pg_advisory_xact_lock(hashtext('laporan-import'))`);
    const { period, changes } = await planChanges(client, parsed);
    const batch = (await client.query('SELECT gen_random_uuid() AS id')).rows[0].id;
    let statusApplied = 0, rateApplied = 0;

    for (const c of changes) {
      if (c.state !== 'ok') continue;

      if (c.rate) {
        const { c1, c2 } = c.rate.next;
        await client.query(
          `UPDATE business_units SET rate1_amount = $2, rate1_from = $3, rate2_amount = $4, rate2_from = $5 WHERE id = $1`,
          [c.unitId, c1 ? c1.amount : null, c1 ? `${ymKey(c1.ym)}-01` : null, c2 ? c2.amount : null, c2 ? `${ymKey(c2.ym)}-01` : null]
        );
        await client.query(
          `INSERT INTO audit_logs (actor_id, action, entity, entity_id, unit_id, old_value, new_value, note, batch_id)
           VALUES ($1, 'rate_changed', 'business_units', $2, $2, $3, $4, $5, $6)`,
          [actorId, c.unitId, JSON.stringify({ tarif: c.rate.from }), JSON.stringify({ tarif: c.rate.to }), c.note || null, batch]
        );
        rateApplied++;
      }

      if (c.statusChange) {
        await client.query(
          `UPDATE payments SET status = 'cancelled', reject_reason = $3
           WHERE business_unit_id = $1 AND period_id = $2 AND status IN ('awaiting','pending')`,
          [c.unitId, period.id, 'Diganti koreksi manual admin']
        );
        let entityId, dueNow = c.due;
        if (c.to === 'Lunas') {
          // Hitung ulang kekurangan setelah tarif (kalau baru diubah) supaya unit benar-benar lunas.
          dueNow = Number((await client.query(`SELECT iuran_due($1, $2) AS due`, [period.id, c.unitId])).rows[0].due);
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
        statusApplied++;
      }
    }
    await client.query('COMMIT');
    return { statusApplied, rateApplied, batchId: batch, period, changes };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
