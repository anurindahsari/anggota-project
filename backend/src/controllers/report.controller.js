import multer from 'multer';
import { query } from '../config/db.js';
import { getPeriod, getRows, buildWorkbook, parseUpload, planChanges, applyChanges } from '../services/report.service.js';

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const uploadReportFile = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (/\.xlsx$/i.test(file.originalname)) cb(null, true);
    else cb(new Error('Format file harus Excel (.xlsx).'));
  },
}).single('file');

// GET /admin/periods
export const listPeriods = wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT id, name, (end_date >= now()) AS is_current FROM membership_periods ORDER BY start_date DESC LIMIT 12`
  );
  res.json({ periods: rows });
});

// GET /admin/report/xlsx?periodId=
export const downloadReport = wrap(async (req, res) => {
  const { periodId } = req.query;
  if (periodId && !UUID_RE.test(periodId)) return res.status(400).json({ error: 'Periode tidak valid.' });
  const period = await getPeriod({ query }, periodId || null);
  if (!period) return res.status(404).json({ error: 'Periode iuran belum ada.' });

  const rows = await getRows({ query }, period);
  const actor = (await query('SELECT full_name FROM owners WHERE id = $1', [req.ownerId])).rows[0];
  const wb = await buildWorkbook(period, rows, actor?.full_name);

  const day = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
  const slug = period.name.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="Laporan-${slug}-${day}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
});

async function readUpload(req) {
  if (!req.file) throw Object.assign(new Error('Pilih file Excel dulu.'), { status: 400 });
  try { return await parseUpload(req.file.buffer); }
  catch (e) { throw Object.assign(e, { status: 400 }); }
}

const summarize = (changes) => ({
  ok: changes.filter((c) => c.state === 'ok').length,
  error: changes.filter((c) => c.state === 'error').length,
  skip: changes.filter((c) => c.state === 'skip').length,
  status: changes.filter((c) => c.state === 'ok' && c.statusChange).length,
  rate: changes.filter((c) => c.state === 'ok' && c.rate).length,
});
const slim = (changes) => changes.map((c) => ({ ...c, rate: c.rate ? { from: c.rate.from, to: c.rate.to, statusAfter: c.rate.statusAfter } : undefined }));

// POST /admin/report/preview  (multipart: file)  -> daftar perubahan, belum mengubah apa pun
export const previewImport = wrap(async (req, res) => {
  const parsed = await readUpload(req);
  const { period, changes, untouched } = await planChanges({ query }, parsed);
  res.json({ period: period.name, counts: summarize(changes), untouched, changes: slim(changes) });
});

// POST /admin/report/apply  (multipart: file)
export const applyImport = wrap(async (req, res) => {
  const parsed = await readUpload(req);
  const { statusApplied, rateApplied, period, changes } = await applyChanges(parsed, req.ownerId);
  const parts = [];
  if (rateApplied) parts.push(`tarif ${rateApplied} unit diperbarui`);
  if (statusApplied) parts.push(`status ${statusApplied} unit diubah`);
  res.json({ message: parts.length ? `Berhasil: ${parts.join(' dan ')}.` : 'Tidak ada perubahan yang diterapkan.', statusApplied, rateApplied, period: period.name, counts: summarize(changes) });
});

// GET /admin/history?limit=&offset=&q=
export const listHistory = wrap(async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 30, 1), 100);
  const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);
  const q = String(req.query.q || '').trim();
  const params = [limit + 1, offset];
  let where = `a.action IN ('report_set_lunas','report_set_belum_lunas','rate_changed','payment_verified','payment_rejected','owner_updated','unit_updated','phone_changed')`;
  if (q) { params.push(`%${q}%`); where += ` AND (COALESCE(bu.business_name,'') ILIKE $3 OR COALESCE(uo.full_name,'') ILIKE $3 OR COALESCE(eo.full_name,'') ILIKE $3 OR COALESCE(a.note,'') ILIKE $3 OR COALESCE(actor.full_name,'') ILIKE $3)`; }
  const { rows } = await query(
    `SELECT a.id, a.created_at, a.action, a.note, a.batch_id, a.old_value, a.new_value,
            actor.full_name AS actor_name,
            COALESCE(bu.business_name, pbu.business_name) AS business_name, COALESCE(bu.unit_number, pbu.unit_number) AS unit_number,
            COALESCE(uo.full_name, puo.full_name, eo.full_name) AS owner_name
     FROM audit_logs a
     LEFT JOIN owners actor ON actor.id = a.actor_id
     LEFT JOIN business_units bu ON bu.id = a.unit_id
     LEFT JOIN owners uo ON uo.id = bu.owner_id
     LEFT JOIN payments pay ON a.entity = 'payments' AND a.unit_id IS NULL AND pay.id = a.entity_id
     LEFT JOIN business_units pbu ON pbu.id = pay.business_unit_id
     LEFT JOIN owners puo ON puo.id = pbu.owner_id
     LEFT JOIN owners eo ON a.entity = 'owners' AND eo.id = a.entity_id
     WHERE ${where}
     ORDER BY a.created_at DESC
     LIMIT $1 OFFSET $2`,
    params
  );
  res.json({ items: rows.slice(0, limit), hasMore: rows.length > limit });
});
