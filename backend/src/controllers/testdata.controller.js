import { pool, query } from '../config/db.js';

// Kata yang menandai data uji coba pada nama/judul. Hanya MENEBAK: hasilnya ditinjau admin dulu, tidak dihapus otomatis.
const PATTERN = '(dummy|\\mtest\\M|\\mtesting\\M|\\mtes\\M|uji coba|\\mcontoh\\M|\\msample\\M|asdf)';

// GET /admin/test-data
export async function listTestData(req, res) {
  const galleries = (await query(
    `SELECT id, title, event_date, is_public FROM gallery_posts WHERE title ~* $1 OR caption ~* $1 ORDER BY created_at DESC`, [PATTERN]
  )).rows;
  const events = (await query(
    `SELECT e.id, e.title, e.event_date,
            (SELECT COUNT(*) FROM event_registrations er WHERE er.event_id = e.id)::int AS registrations
     FROM events e WHERE e.title ~* $1 OR e.description ~* $1 ORDER BY e.event_date DESC`, [PATTERN]
  )).rows;
  const owners = (await query(
    `SELECT o.id, o.full_name, o.phone,
            COALESCE(json_agg(bu.business_name) FILTER (WHERE bu.id IS NOT NULL), '[]') AS units
     FROM owners o LEFT JOIN business_units bu ON bu.owner_id = o.id
     WHERE o.role <> 'admin' AND (o.full_name ~* $1 OR bu.business_name ~* $1)
     GROUP BY o.id ORDER BY o.full_name`, [PATTERN]
  )).rows;
  // Pembayaran: milik unit/pemilik yang tampak uji coba, atau bernominal sangat kecil (di bawah Rp10.000).
  const payments = (await query(
    `SELECT p.id, p.status, p.amount, p.unique_code, p.proof_url, p.created_at, bu.business_name, o.full_name AS owner_name
     FROM payments p
     JOIN business_units bu ON bu.id = p.business_unit_id
     JOIN owners o ON o.id = bu.owner_id
     WHERE o.role <> 'admin' AND (bu.business_name ~* $1 OR o.full_name ~* $1 OR p.amount < 10000)
     ORDER BY p.created_at DESC LIMIT 200`, [PATTERN]
  )).rows;
  res.json({ galleries, events, owners, payments });
}

// POST /admin/test-data/delete  { galleryIds, eventIds, ownerIds, paymentIds }
export async function deleteTestData(req, res) {
  const pick = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
  const galleryIds = pick(req.body.galleryIds), eventIds = pick(req.body.eventIds);
  const ownerIds = pick(req.body.ownerIds), paymentIds = pick(req.body.paymentIds);
  if (galleryIds.length + eventIds.length + ownerIds.length + paymentIds.length === 0) {
    return res.status(400).json({ error: 'Belum ada data yang dipilih.' });
  }
  if (ownerIds.includes(req.ownerId)) return res.status(400).json({ error: 'Akunmu sendiri tidak bisa dihapus.' });

  const client = await pool.connect();
  const done = { galeri: 0, acara: 0, pemilik: 0, pembayaran: 0 };
  try {
    await client.query('BEGIN');
    const log = (entity, row) => client.query(
      `INSERT INTO audit_logs (actor_id, action, entity, entity_id, old_value, note) VALUES ($1, 'delete_test_data', $2, $3, $4, 'Hapus data uji coba')`,
      [req.ownerId, entity, row.id, JSON.stringify(row)]
    );
    if (paymentIds.length) {
      const r = await client.query(`DELETE FROM payments WHERE id = ANY($1::uuid[]) RETURNING id, business_unit_id, amount, status, proof_url`, [paymentIds]);
      for (const row of r.rows) await log('payment', row);
      done.pembayaran += r.rowCount;
    }
    if (ownerIds.length) {
      // Admin tidak pernah ikut terhapus. Unit dan pembayarannya ikut terhapus lewat cascade.
      const r = await client.query(`DELETE FROM owners WHERE id = ANY($1::uuid[]) AND role <> 'admin' RETURNING id, full_name, phone`, [ownerIds]);
      for (const row of r.rows) await log('owner', row);
      done.pemilik += r.rowCount;
    }
    if (eventIds.length) {
      await client.query(`UPDATE wa_blast_logs SET event_id = NULL WHERE event_id = ANY($1::uuid[])`, [eventIds]);
      const r = await client.query(`DELETE FROM events WHERE id = ANY($1::uuid[]) RETURNING id, title`, [eventIds]);
      for (const row of r.rows) await log('event', row);
      done.acara += r.rowCount;
    }
    if (galleryIds.length) {
      const r = await client.query(`DELETE FROM gallery_posts WHERE id = ANY($1::uuid[]) RETURNING id, title`, [galleryIds]);
      for (const row of r.rows) await log('gallery_post', row);
      done.galeri += r.rowCount;
    }
    await client.query('COMMIT');
    res.json({ message: `Terhapus: ${done.pemilik} pemilik, ${done.pembayaran} pembayaran, ${done.acara} acara, ${done.galeri} postingan galeri.`, done });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: 'Penghapusan dibatalkan karena ada kendala: ' + err.message });
  } finally {
    client.release();
  }
}
