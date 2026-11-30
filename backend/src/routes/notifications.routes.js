import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { query } from '../config/db.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const router = Router();

const safe = (fn) => (req, res) =>
  Promise.resolve(fn(req, res)).catch((err) => {
    console.error('[notifications]', err);
    if (!res.headersSent) res.status(500).json({ error: 'Terjadi kesalahan di server, coba lagi.' });
  });

// GET /notifications - 20 terbaru + jumlah yang belum dibaca
router.get('/', requireAuth, safe(async (req, res) => {
  const { rows } = await query(
    `SELECT id, type, title, body, link, read_at, created_at
     FROM notifications WHERE owner_id = $1 ORDER BY created_at DESC LIMIT 20`,
    [req.ownerId]
  );
  const { rows: count } = await query(
    `SELECT COUNT(*)::int AS unread FROM notifications WHERE owner_id = $1 AND read_at IS NULL`,
    [req.ownerId]
  );
  res.json({ notifications: rows, unread: count[0].unread });
}));

// GET /notifications/badge - angka kecil untuk menu: notifikasi belum dibaca,
// dan (khusus admin/bendahara) jumlah bukti transfer yang menunggu verifikasi.
router.get('/badge', requireAuth, safe(async (req, res) => {
  const { rows } = await query(
    `SELECT COUNT(*)::int AS unread FROM notifications WHERE owner_id = $1 AND read_at IS NULL`,
    [req.ownerId]
  );
  let pendingPayments = 0, newTickets = 0;
  if (req.ownerRole === 'admin' || req.ownerRole === 'treasurer') {
    const p = await query(`SELECT COUNT(*)::int AS n FROM payments WHERE status = 'pending'`);
    pendingPayments = p.rows[0].n;
    newTickets = (await query(`SELECT COUNT(*)::int AS n FROM tickets WHERE status = 'baru'`)).rows[0].n;
  }
  res.json({ unread: rows[0].unread, pendingPayments, newTickets });
}));

// POST /notifications/read-all
router.post('/read-all', requireAuth, safe(async (req, res) => {
  await query(`UPDATE notifications SET read_at = now() WHERE owner_id = $1 AND read_at IS NULL`, [req.ownerId]);
  res.json({ message: 'Semua notifikasi ditandai sudah dibaca.' });
}));

// POST /notifications/:id/read
router.post('/:id/read', requireAuth, safe(async (req, res) => {
  if (!UUID_RE.test(req.params.id)) return res.status(400).json({ error: 'ID tidak valid.' });
  await query(
    `UPDATE notifications SET read_at = now() WHERE id = $1 AND owner_id = $2 AND read_at IS NULL`,
    [req.params.id, req.ownerId]
  );
  res.json({ message: 'OK' });
}));

export default router;
