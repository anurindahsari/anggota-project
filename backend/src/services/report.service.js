import ExcelJS from 'exceljs';
import { pool } from '../config/db.js';

// Laporan iuran per unit usaha dalam bentuk file Excel (.xlsx) + pembacaan kembali file yang sudah dikoreksi.
// Kolom kuning (Ubah status jadi, Catatan) dipakai admin untuk koreksi manual; saat diunggah ulang
// sistem menampilkan pratinjau dulu, baru menerapkan dan mencatatnya ke riwayat perubahan.

export const SHEET = 'Laporan Iuran';
const HEADERS = ['No', 'Nama pemilik', 'Nama usaha', 'Bidang usaha', 'Nomor unit', 'Iuran (Rp)', 'Sudah dibayar (Rp)', 'Status', 'Tanggal lunas', 'Ubah status jadi', 'Catatan koreksi', 'ID Unit (jangan diubah)', 'Status saat diunduh'];
const HEADER_ROW = 4;
const FIRST_ROW = 5;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const statusOf = (r) => {
  const paid = Number(r.paid), due = Number(r.due);
  if (paid >= due) return 'Lunas';
  if (paid > 0) return 'Kurang bayar';
  if (r.has_pending) return 'Menunggu dicek';
  return 'Belum bayar';
};

export async function getPeriod(db, periodId) {
  const { rows } = periodId
    ? await db.query('SELECT id, name, amount_due FROM membership_periods WHERE id = $1', [periodId])
    : await db.query('SELECT id, name, amount_due FROM membership_periods WHERE end_date >= now() ORDER BY start_date DESC LIMIT 1');
  return rows[0] || null;
}

export async function getRows(db, period) {
  const { rows } = await db.query(
    `SELECT bu.id, o.full_name, bu.business_name, bu.business_type, bu.unit_number,
            COALESCE(bu.standard_amount_due, $2::numeric) AS due,
            COALESCE(v.paid, 0) AS paid, v.last_at,
            EXISTS (SELECT 1 FROM payments p WHERE p.business_unit_id = bu.id AND p.period_id = $1 AND p.status = 'pending') AS has_pending
     FROM business_units bu
     JOIN owners o ON o.id = bu.owner_id
     LEFT JOIN LATERAL (
       SELECT SUM(amount) AS paid, MAX(verified_at) AS last_at FROM payments
       WHERE business_unit_id = bu.id AND period_id = $1 AND status = 'verified'
     ) v ON true
     ORDER BY o.full_name, bu.business_name, bu.unit_number`,
    [period.id, period.amount_due]
  );
  return rows.map((r) => ({ ...r, status: statusOf(r) }));
}

const WIB_MS = 7 * 3600 * 1000;
const fmtTanggal = (d) => d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' });

export async function buildWorkbook(period, rows, actorName) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Portal Hiswana Migas DPC Surabaya';
  wb.created = new Date();

  const ws = wb.addWorksheet(SHEET, { views: [{ state: 'frozen', xSplit: 3, ySplit: HEADER_ROW }] });
  const widths = [5, 30, 36, 14, 13, 15, 18, 16, 16, 20, 38, 38, 18];
  widths.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  ws.getColumn(12).hidden = true;
  ws.getColumn(13).hidden = true;

  const counts = rows.reduce((a, r) => { a[r.status] = (a[r.status] || 0) + 1; return a; }, {});
  const lunas = counts['Lunas'] || 0;

  ws.mergeCells('A1:K1');
  ws.getCell('A1').value = `Laporan ${period.name} - Hiswana Migas DPC Surabaya`;
  ws.getCell('A1').font = { size: 16, bold: true, color: { argb: 'FF1B2133' } };
  ws.getRow(1).height = 26;

  ws.mergeCells('A2:K2');
  ws.getCell('A2').value = `Diunduh ${fmtTanggal(new Date())}${actorName ? ` oleh ${actorName}` : ''}. ${lunas} dari ${rows.length} unit usaha sudah lunas, ${rows.length - lunas} belum.`;
  ws.getCell('A2').font = { size: 11, color: { argb: 'FF656D80' } };

  ws.mergeCells('A3:K3');
  ws.getCell('A3').value = 'Perlu koreksi manual? Isi kolom kuning (J dan K) pada baris yang berubah, simpan, lalu unggah kembali file ini di menu Laporan iuran. Kolom lain jangan diubah.';
  ws.getCell('A3').font = { size: 11, color: { argb: 'FF7A5200' } };
  ws.getCell('A3').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF6E0' } };
  ws.getCell('A3').alignment = { vertical: 'middle', wrapText: true };
  ws.getRow(3).height = 32;

  const head = ws.getRow(HEADER_ROW);
  HEADERS.forEach((h, i) => { head.getCell(i + 1).value = h; });
  head.height = 32;
  head.eachCell({ includeEmpty: false }, (c, col) => {
    const editable = col === 10 || col === 11;
    c.font = { bold: true, color: { argb: editable ? 'FF4A3600' : 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: editable ? 'FFFFD966' : 'FF355FF7' } };
    c.alignment = { vertical: 'middle', horizontal: col >= 6 && col <= 7 ? 'right' : ([1, 8, 9].includes(col) ? 'center' : 'left'), wrapText: true };
  });

  const STATUS_STYLE = {
    'Lunas': { bg: 'FFE9F9EE', fg: 'FF157F3C' },
    'Kurang bayar': { bg: 'FFFFF1D6', fg: 'FF8A5A00' },
    'Menunggu dicek': { bg: 'FFEEF1FF', fg: 'FF355FF7' },
    'Belum bayar': { bg: 'FFFDEEEE', fg: 'FFBB2020' },
  };
  const line = { style: 'thin', color: { argb: 'FFE3E6EF' } };

  rows.forEach((r, i) => {
    const row = ws.getRow(FIRST_ROW + i);
    row.values = [
      i + 1, r.full_name, r.business_name, r.business_type, r.unit_number || '-',
      Number(r.due), Number(r.paid), r.status,
      r.status === 'Lunas' && r.last_at ? new Date(new Date(r.last_at).getTime() + WIB_MS) : '',
      '', '', r.id, r.status,
    ];
    row.height = 20;
    for (let c = 1; c <= 11; c++) {
      const cell = row.getCell(c);
      cell.border = { top: line, bottom: line, left: line, right: line };
      cell.alignment = { vertical: 'middle', horizontal: [1, 8, 9].includes(c) ? 'center' : (c === 6 || c === 7 ? 'right' : 'left'), indent: c === 6 || c === 7 ? 1 : 0 };
    }
    row.getCell(6).numFmt = '#,##0';
    row.getCell(7).numFmt = '#,##0';
    row.getCell(9).numFmt = 'dd mmm yyyy';
    const st = STATUS_STYLE[r.status];
    const sc = row.getCell(8);
    sc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: st.bg } };
    sc.font = { bold: true, color: { argb: st.fg } };
    for (const c of [10, 11]) row.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF9DB' } };
    row.getCell(10).dataValidation = {
      type: 'list', allowBlank: true, formulae: ['"Lunas,Belum lunas"'],
      showErrorMessage: true, errorTitle: 'Pilihan tidak valid', error: 'Pilih Lunas atau Belum lunas dari daftar.',
    };
  });

  const last = FIRST_ROW + rows.length - 1;
  const tot = ws.getRow(last + 2);
  tot.getCell(2).value = 'Total';
  tot.getCell(6).value = { formula: `SUM(F${FIRST_ROW}:F${last})`, result: rows.reduce((a, r) => a + Number(r.due), 0) };
  tot.getCell(7).value = { formula: `SUM(G${FIRST_ROW}:G${last})`, result: rows.reduce((a, r) => a + Number(r.paid), 0) };
  [2, 6, 7].forEach((c) => { tot.getCell(c).font = { bold: true }; });
  tot.getCell(6).numFmt = '#,##0';
  tot.getCell(7).numFmt = '#,##0';
  tot.getCell(6).alignment = { horizontal: 'right' };
  tot.getCell(7).alignment = { horizontal: 'right' };

  ws.autoFilter = { from: { row: HEADER_ROW, column: 1 }, to: { row: last, column: 11 } };
  ws.pageSetup = { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: `${HEADER_ROW}:${HEADER_ROW}` };

  // Lembar petunjuk
  const help = wb.addWorksheet('Cara pakai');
  help.getColumn(1).width = 110;
  const lines = [
    ['Cara memakai laporan ini', true],
    ['', false],
    ['1. Lihat saja: lembar "Laporan Iuran" berisi status iuran semua unit usaha. Gunakan tombol filter di judul kolom untuk mencari atau menyaring.', false],
    ['2. Mau koreksi manual (misalnya pembayaran tunai atau salah catat)? Pada baris yang bersangkutan isi kolom kuning:', false],
    ['      Ubah status jadi  : pilih Lunas atau Belum lunas dari daftar.', false],
    ['      Catatan koreksi   : wajib diisi, tulis alasannya singkat (contoh: "Bayar tunai ke bendahara 5 Des").', false],
    ['3. Simpan file (tetap format .xlsx), lalu buka menu Laporan iuran di portal dan unggah file ini.', false],
    ['4. Sistem menampilkan pratinjau perubahan. Periksa, lalu tekan Terapkan perubahan. Semua perubahan tercatat di Riwayat perubahan.', false],
    ['', false],
    ['Yang perlu diperhatikan', true],
    ['- Jangan menghapus atau menggeser kolom, dan jangan mengubah kolom lain selain dua kolom kuning.', false],
    ['- Kalau status sebuah unit sudah berubah di portal setelah file ini diunduh, baris itu tidak akan diterapkan. Unduh ulang laporan terbaru.', false],
    ['- Mengubah ke Lunas mencatat pembayaran manual sebesar kekurangannya. Mengubah ke Belum lunas membatalkan pembayaran yang sudah terverifikasi (datanya tidak dihapus).', false],
  ];
  lines.forEach(([t, bold], i) => {
    const c = help.getCell(`A${i + 1}`);
    c.value = t;
    c.font = { bold, size: bold ? 14 : 11 };
    c.alignment = { wrapText: true, vertical: 'top' };
  });

  const meta = wb.addWorksheet('meta', { state: 'veryHidden' });
  meta.getCell('A1').value = 'periodId';
  meta.getCell('B1').value = period.id;

  return wb;
}

const cellText = (c) => (c && c.text != null ? String(c.text).trim() : '');

// Baca file yang diunggah. Mengembalikan { periodId, items:[{row, unitId, baseline, target, note}] } atau melempar Error berpesan jelas.
export async function parseUpload(buffer) {
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(buffer); } catch { throw new Error('File tidak bisa dibaca. Pastikan file berformat Excel (.xlsx) hasil unduhan dari portal.'); }
  const ws = wb.getWorksheet(SHEET);
  const meta = wb.getWorksheet('meta');
  const periodId = meta ? cellText(meta.getCell('B1')) : '';
  if (!ws || !UUID_RE.test(periodId) || cellText(ws.getCell(HEADER_ROW, 12)) !== HEADERS[11]) {
    throw new Error('File ini bukan laporan hasil unduhan portal, atau kolomnya sudah diubah. Unduh laporan baru lalu isi kolom kuningnya.');
  }
  const items = [];
  for (let r = FIRST_ROW; r <= ws.rowCount; r++) {
    const unitId = cellText(ws.getCell(r, 12));
    if (!UUID_RE.test(unitId)) continue;
    items.push({
      row: r, unitId,
      baseline: cellText(ws.getCell(r, 13)),
      target: cellText(ws.getCell(r, 10)),
      note: cellText(ws.getCell(r, 11)),
    });
  }
  return { periodId, items };
}

// Cocokkan isian admin dengan kondisi terkini. Tidak mengubah apa pun.
export async function planChanges(db, parsed) {
  const period = await getPeriod(db, parsed.periodId);
  if (!period) throw new Error('Periode iuran pada file tidak ditemukan.');
  const current = new Map((await getRows(db, period)).map((r) => [r.id, r]));

  const changes = [];
  let untouched = 0;
  for (const it of parsed.items) {
    if (!it.target && !it.note) { untouched++; continue; }
    const cur = current.get(it.unitId);
    const base = { row: it.row, unitId: it.unitId, note: it.note, target: it.target };
    if (!cur) { changes.push({ ...base, state: 'error', message: 'Unit usaha tidak ditemukan di portal.' }); continue; }
    const info = { ...base, owner: cur.full_name, business: cur.business_name, unitNumber: cur.unit_number, from: cur.status, due: Number(cur.due), paid: Number(cur.paid) };
    const target = ['lunas', 'belum lunas'].find((t) => t === it.target.toLowerCase());
    if (!target) { changes.push({ ...info, state: 'error', message: it.target ? 'Kolom "Ubah status jadi" hanya boleh Lunas atau Belum lunas.' : 'Catatan terisi tetapi "Ubah status jadi" kosong.' }); continue; }
    const to = target === 'lunas' ? 'Lunas' : 'Belum lunas';
    info.to = to;
    if (it.note.length < 3) { changes.push({ ...info, state: 'error', message: 'Catatan koreksi wajib diisi (minimal 3 huruf).' }); continue; }
    if (it.note.length > 300) { changes.push({ ...info, state: 'error', message: 'Catatan koreksi maksimal 300 karakter.' }); continue; }
    if (it.baseline && it.baseline !== cur.status) { changes.push({ ...info, state: 'error', message: `Status sudah berubah sejak file diunduh (sekarang: ${cur.status}). Unduh laporan terbaru.` }); continue; }
    if (to === 'Lunas' && cur.status === 'Lunas') { changes.push({ ...info, state: 'skip', message: 'Sudah berstatus Lunas.' }); continue; }
    if (to === 'Belum lunas' && cur.paid <= 0) { changes.push({ ...info, state: 'skip', message: `Belum ada pembayaran terverifikasi (status: ${cur.status}).` }); continue; }
    changes.push({ ...info, state: 'ok' });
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
    let applied = 0;

    for (const c of changes) {
      if (c.state !== 'ok') continue;
      await client.query(
        `UPDATE payments SET status = 'cancelled', reject_reason = $3
         WHERE business_unit_id = $1 AND period_id = $2 AND status IN ('awaiting','pending')`,
        [c.unitId, period.id, 'Diganti koreksi manual admin']
      );
      let entityId;
      if (c.to === 'Lunas') {
        const remaining = Math.max(0, c.due - c.paid);
        const ins = await client.query(
          `INSERT INTO payments (business_unit_id, period_id, amount, method, status, verified_by, verified_at, unique_code)
           VALUES ($1, $2, $3, 'manual_admin', 'verified', $4, now(), 0) RETURNING id`,
          [c.unitId, period.id, remaining, actorId]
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
         JSON.stringify({ status: c.to, paid: c.to === 'Lunas' ? c.due : 0, period: period.name }),
         c.note, batch]
      );
      applied++;
    }
    await client.query('COMMIT');
    return { applied, batchId: batch, period, changes };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
