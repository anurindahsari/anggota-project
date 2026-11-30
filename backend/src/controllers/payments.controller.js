import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { query } from '../config/db.js';
import { notifyUnitOwner } from '../services/notifications.service.js';

// Alur pembayaran transfer manual dengan kode unik:
//   1. Anggota membuka halaman bayar  → POST /payments/intent  → server menghitung kekurangan iuran
//      dan memberi kode unik kecil (1–99). Status baris: 'awaiting' (belum ada bukti).
//   2. Anggota transfer sesuai total (iuran + kode unik), upload bukti → POST /payments/manual
//      → status 'pending' (menunggu admin).
//   3. Admin mencocokkan total dengan mutasi rekening → approve ('verified') atau tolak ('rejected').
// Nominal yang dicatat sebagai iuran (kolom amount) TIDAK termasuk kode unik; kode unik hanya penanda.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const AWAITING_DAYS = 7;
const CODE_TIERS = [[1, 99], [100, 199]]; // dipakai berurutan; tingkat kedua hanya bila tingkat pertama penuh

const rupiah = (n) => `Rp${Number(n).toLocaleString('id-ID')}`;

// Express 4 tidak menangkap error dari fungsi async; tanpa ini satu error database bisa
// membuat request menggantung atau proses mati.
const wrap = (fn) => (req, res) =>
  Promise.resolve(fn(req, res)).catch((err) => {
    console.error('[payments]', err);
    if (!res.headersSent) res.status(500).json({ error: 'Terjadi kesalahan di server, coba lagi.' });
  });

function intentPayload(row, businessName) {
  const base = Math.round(Number(row.amount));
  return {
    paymentId: row.id,
    businessName,
    baseAmount: base,
    uniqueCode: row.unique_code,
    totalTransfer: base + row.unique_code,
    expiresAt: row.expires_at,
  };
}

// Pilih kode unik yang total transfernya belum dipegang pembayaran terbuka lain, lalu simpan barisnya.
async function insertAwaiting({ businessUnitId, periodId, base }) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const { rows: taken } = await query(
      `SELECT (amount + unique_code) AS total FROM payments
       WHERE status IN ('awaiting','pending') AND unique_code > 0
         AND (amount + unique_code) BETWEEN $1 AND $2`,
      [base + 1, base + CODE_TIERS[CODE_TIERS.length - 1][1]]
    );
    const takenTotals = new Set(taken.map((r) => Math.round(Number(r.total))));

    let code = null;
    for (const [lo, hi] of CODE_TIERS) {
      const free = [];
      for (let c = lo; c <= hi; c++) if (!takenTotals.has(base + c)) free.push(c);
      if (free.length > 0) {
        code = free[Math.floor(Math.random() * free.length)];
        break;
      }
    }
    if (code === null) return null; // semua kode terpakai

    try {
      const { rows } = await query(
        `INSERT INTO payments (business_unit_id, period_id, amount, unique_code, method, status, expires_at)
         VALUES ($1, $2, $3, $4, 'manual_transfer', 'awaiting', now() + ($5 || ' days')::interval)
         RETURNING id, amount, unique_code, expires_at`,
        [businessUnitId, periodId, base, code, String(AWAITING_DAYS)]
      );
      return rows[0];
    } catch (err) {
      // Dua orang mengambil total yang sama di waktu bersamaan: ulangi dengan data terbaru.
      if (err.code === '23505' && err.constraint === 'uq_payments_open_total') continue;
      throw err;
    }
  }
  return null;
}

// POST /payments/intent  { businessUnitId, periodId }
// Nominal dihitung server (bukan dari browser) dan unit harus milik pemilik yang login.
export const createIntentHandler = wrap(async (req, res) => {
  const { businessUnitId, periodId } = req.body || {};
  if (!UUID_RE.test(businessUnitId || '') || !UUID_RE.test(periodId || '')) {
    return res.status(400).json({ error: 'Data unit atau periode tidak valid.' });
  }

  const { rows } = await query(
    `SELECT bu.id, bu.business_name,
            COALESCE(bu.standard_amount_due, mp.amount_due) AS due,
            COALESCE((SELECT SUM(p.amount) FROM payments p
                      WHERE p.business_unit_id = bu.id AND p.period_id = mp.id AND p.status = 'verified'), 0) AS paid
     FROM business_units bu
     JOIN membership_periods mp ON mp.id = $2
     WHERE bu.id = $1 AND bu.owner_id = $3`,
    [businessUnitId, periodId, req.ownerId]
  );
  const unit = rows[0];
  if (!unit) return res.status(404).json({ error: 'Badan usaha atau periode tidak ditemukan.' });

  const shortfall = Math.round(Number(unit.due) - Number(unit.paid));
  if (shortfall <= 0) return res.status(409).json({ error: 'Iuran periode ini sudah lunas.' });

  // Lepaskan kode dari permintaan yang sudah lama tidak dilanjutkan.
  await query(`UPDATE payments SET status = 'expired' WHERE status = 'awaiting' AND expires_at < now()`);

  const { rows: open } = await query(
    `SELECT id, status, amount, unique_code, expires_at FROM payments
     WHERE business_unit_id = $1 AND period_id = $2 AND status IN ('awaiting','pending')
     ORDER BY created_at DESC LIMIT 1`,
    [businessUnitId, periodId]
  );

  if (open[0]?.status === 'pending') {
    return res.status(409).json({ error: 'Bukti transfer untuk unit ini sudah dikirim dan sedang diverifikasi admin.' });
  }
  if (open[0]?.status === 'awaiting') {
    if (Math.round(Number(open[0].amount)) === shortfall && open[0].unique_code > 0) {
      return res.json(intentPayload(open[0], unit.business_name)); // pakai kode yang sama kalau halaman dibuka ulang
    }
    // Kekurangan berubah sejak kode dibuat: kode lama tidak berlaku lagi.
    await query(`UPDATE payments SET status = 'expired' WHERE id = $1`, [open[0].id]);
  }

  let created;
  try {
    created = await insertAwaiting({ businessUnitId, periodId, base: shortfall });
  } catch (err) {
    if (err.code === '23505' && err.constraint === 'uq_payments_open_unit_period') {
      return res.status(409).json({ error: 'Permintaan pembayaran untuk unit ini sedang diproses, muat ulang halaman.' });
    }
    throw err;
  }
  if (!created) {
    return res.status(503).json({ error: 'Kode transfer sedang penuh. Coba lagi nanti atau hubungi sekretariat.' });
  }

  res.json(intentPayload(created, unit.business_name));
});

// POST /payments/manual  { paymentId, proofUrl }
// Melekatkan bukti transfer ke permintaan bayar milik pemilik yang login, lalu menunggu admin.
export const submitManualProofHandler = wrap(async (req, res) => {
  const { paymentId, proofUrl } = req.body || {};
  if (!UUID_RE.test(paymentId || '')) return res.status(400).json({ error: 'Permintaan pembayaran tidak valid.' });

  // Hanya berkas yang diunggah lewat /uploads-api/proof yang diterima, bukan alamat sembarang.
  const match = /^\/uploads\/([A-Za-z0-9][A-Za-z0-9._-]*)$/.exec(proofUrl || '');
  if (!match || match[1].includes('..')) {
    return res.status(400).json({ error: 'Bukti transfer tidak valid, upload ulang.' });
  }
  const uploadDir = path.resolve(process.env.UPLOAD_DIR || './uploads');
  let fileBuffer;
  try {
    fileBuffer = await fs.readFile(path.join(uploadDir, match[1]));
  } catch {
    return res.status(400).json({ error: 'Berkas bukti tidak ditemukan di server, upload ulang.' });
  }
  const proofHash = crypto.createHash('sha256').update(fileBuffer).digest('hex');

  const { rows } = await query(
    `SELECT p.id, p.status, p.amount, p.unique_code, p.expires_at
     FROM payments p
     JOIN business_units bu ON bu.id = p.business_unit_id
     WHERE p.id = $1 AND bu.owner_id = $2`,
    [paymentId, req.ownerId]
  );
  const payment = rows[0];
  if (!payment) return res.status(404).json({ error: 'Permintaan pembayaran tidak ditemukan.' });
  if (payment.status === 'pending') {
    return res.status(409).json({ error: 'Bukti transfer sudah dikirim dan sedang diverifikasi admin.' });
  }
  const expired = payment.status === 'expired' || (payment.expires_at && new Date(payment.expires_at) < new Date());
  if (expired) {
    return res.status(410).json({ error: 'Kode transfer ini sudah kedaluwarsa. Buka lagi halaman bayar untuk mendapat kode baru.' });
  }
  if (payment.status !== 'awaiting') {
    return res.status(409).json({ error: 'Pembayaran ini sudah diproses.' });
  }

  // Bukti yang persis sama (byte per byte) tidak boleh dipakai dua kali.
  const dup = await query(
    `SELECT 1 FROM payments WHERE proof_hash = $1 AND status IN ('pending','verified') AND id <> $2 LIMIT 1`,
    [proofHash, paymentId]
  );
  if (dup.rows.length > 0) {
    return res.status(409).json({ error: 'Bukti transfer ini sudah pernah dikirim. Upload bukti dari transfer iuran yang sekarang.' });
  }

  const { rows: updated } = await query(
    `UPDATE payments
     SET status = 'pending', proof_url = $2, proof_hash = $3, submitted_at = now()
     WHERE id = $1 AND status = 'awaiting'
     RETURNING id, amount, unique_code`,
    [paymentId, proofUrl, proofHash]
  );
  if (updated.length === 0) return res.status(409).json({ error: 'Pembayaran ini sudah diproses.' });

  res.json({
    message: 'Bukti transfer diterima, menunggu verifikasi admin.',
    reference: `IUR-${String(updated[0].id).replace(/-/g, '').slice(0, 8).toUpperCase()}`,
    totalTransfer: Math.round(Number(updated[0].amount)) + updated[0].unique_code,
  });
});

// POST /payments/:id/approve  (admin) - transfer sudah cocok dengan mutasi rekening
export const approveManualPaymentHandler = wrap(async (req, res) => {
  const { id } = req.params;
  if (!UUID_RE.test(id)) return res.status(400).json({ error: 'ID pembayaran tidak valid.' });

  const { rows } = await query(
    `UPDATE payments SET status = 'verified', verified_by = $2, verified_at = now()
     WHERE id = $1 AND status = 'pending'
     RETURNING business_unit_id, amount`,
    [id, req.ownerId]
  );
  if (rows.length === 0) {
    return res.status(409).json({ error: 'Pembayaran ini sudah diproses atau tidak ditemukan.' });
  }

  await query(
    `INSERT INTO audit_logs (actor_id, action, entity, entity_id, new_value, unit_id)
     VALUES ($1, 'payment_verified', 'payments', $2, '{"status":"verified"}', $3)`,
    [req.ownerId, id, rows[0].business_unit_id]
  );

  await notifyUnitOwner(rows[0].business_unit_id, {
    type: 'payment_verified',
    title: 'Pembayaran iuran terverifikasi',
    body: `Pembayaran iuran ${rupiah(Math.round(Number(rows[0].amount)))} sudah dicocokkan dengan mutasi rekening. Status berubah menjadi Lunas. Terima kasih.`,
    link: '/dashboard',
  });

  res.json({ message: 'Pembayaran dikonfirmasi lunas.' });
});

// POST /payments/:id/reject  { reason }  (admin)
export const rejectManualPaymentHandler = wrap(async (req, res) => {
  const { id } = req.params;
  if (!UUID_RE.test(id)) return res.status(400).json({ error: 'ID pembayaran tidak valid.' });

  const reason = String(req.body?.reason || '').trim();
  if (reason.length < 3) return res.status(400).json({ error: 'Alasan penolakan wajib diisi.' });
  if (reason.length > 300) return res.status(400).json({ error: 'Alasan penolakan maksimal 300 karakter.' });

  const { rows } = await query(
    `UPDATE payments SET status = 'rejected', reject_reason = $3, verified_by = $2, verified_at = now()
     WHERE id = $1 AND status = 'pending'
     RETURNING business_unit_id, period_id`,
    [id, req.ownerId, reason]
  );
  if (rows.length === 0) {
    return res.status(409).json({ error: 'Pembayaran ini sudah diproses atau tidak ditemukan.' });
  }

  await query(
    `INSERT INTO audit_logs (actor_id, action, entity, entity_id, new_value, unit_id, note)
     VALUES ($1, 'payment_rejected', 'payments', $2, $3, $4, $5)`,
    [req.ownerId, id, JSON.stringify({ status: 'rejected', reason }), rows[0].business_unit_id, reason]
  );

  await notifyUnitOwner(rows[0].business_unit_id, {
    type: 'payment_rejected',
    title: 'Bukti transfer belum bisa diverifikasi',
    body: `${reason}. Silakan kirim ulang bukti transfer dari halaman bayar.`,
    link: `/pay/${rows[0].business_unit_id}?periodId=${rows[0].period_id}`,
  });

  res.json({ message: 'Pembayaran ditolak, pemilik sudah diberi tahu.' });
});

const PAYMENT_LIST_SELECT = `
  SELECT p.id, p.amount, p.unique_code, (p.amount + p.unique_code) AS total_transfer,
         p.method, p.status, p.proof_url, p.reject_reason, p.verified_at,
         COALESCE(p.submitted_at, p.created_at) AS submitted_at,
         bu.id AS business_unit_id, bu.business_name, bu.business_type, bu.unit_number,
         o.full_name AS owner_name, mp.name AS period_name
  FROM payments p
  JOIN business_units bu ON bu.id = p.business_unit_id
  JOIN owners o ON o.id = bu.owner_id
  JOIN membership_periods mp ON mp.id = p.period_id`;

// GET /payments/pending  (admin) - bukti transfer yang menunggu dicocokkan
export const listPendingPaymentsHandler = wrap(async (req, res) => {
  const { rows } = await query(
    `${PAYMENT_LIST_SELECT}
     WHERE p.status = 'pending'
     ORDER BY COALESCE(p.submitted_at, p.created_at) ASC`
  );
  res.json({ payments: rows });
});

// GET /payments/recent  (admin) - 30 keputusan terakhir, untuk dicek ulang bila ada yang keliru
export const listRecentPaymentsHandler = wrap(async (req, res) => {
  const { rows } = await query(
    `${PAYMENT_LIST_SELECT}
     WHERE p.status IN ('verified','rejected')
     ORDER BY p.verified_at DESC NULLS LAST
     LIMIT 30`
  );
  res.json({ payments: rows });
});
