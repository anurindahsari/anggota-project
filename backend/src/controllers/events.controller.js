import { query } from '../config/db.js';
import QRCode from 'qrcode';
import { randomUUID } from 'crypto';
import path from 'path';
import fs from 'fs';
import jwt from 'jsonwebtoken';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// GET /events/upcoming
export async function listUpcomingEvents(req, res) {
  const { rows } = await query(
    `SELECT e.id, e.title, e.description, e.event_date, e.location, e.requires_paid_membership, e.notulensi_url, e.notulensi_uploaded_at, e.notulensi_is_public,
            (nr.owner_id IS NOT NULL) AS notulensi_read,
            (er.id IS NOT NULL) AS registered
     FROM events e
     LEFT JOIN notulensi_reads nr ON nr.event_id = e.id AND nr.owner_id = $1
     LEFT JOIN event_registrations er ON er.event_id = e.id AND er.owner_id = $1
     WHERE e.event_date >= now() ORDER BY e.event_date ASC`,
    [req.ownerId]
  );
  res.json({ events: rows });
}

// GET /events/past
export async function listPastEvents(req, res) {
  const { rows } = await query(
    `SELECT e.id, e.title, e.description, e.event_date, e.location, e.notulensi_url, e.notulensi_uploaded_at, e.notulensi_is_public,
            (nr.owner_id IS NOT NULL) AS notulensi_read,
            (er.id IS NOT NULL) AS registered,
            (er.status = 'checked_in') AS attended,
            EXISTS (SELECT 1 FROM event_feedback ef WHERE ef.registration_id = er.id) AS feedback_sent
     FROM events e
     LEFT JOIN notulensi_reads nr ON nr.event_id = e.id AND nr.owner_id = $1
     LEFT JOIN event_registrations er ON er.event_id = e.id AND er.owner_id = $1
     WHERE e.event_date < now() ORDER BY e.event_date DESC`,
    [req.ownerId]
  );
  res.json({ events: rows });
}

// POST /events/:id/notulensi/read
export async function markNotulensiRead(req, res) {
  const { id } = req.params;
  await query(
    `INSERT INTO notulensi_reads (owner_id, event_id) VALUES ($1, $2)
     ON CONFLICT (owner_id, event_id) DO NOTHING`,
    [req.ownerId, id]
  );
  res.json({ message: 'Ditandai sudah dibaca.' });
}

// PATCH /events/:id/notulensi  (admin)  { notulensiUrl?, isPublic? }
// - notulensiUrl: berkas baru dari POST /uploads-api/notulensi (boleh disertai isPublic)
// - isPublic saja: ganti status publik/privat berkas yang sudah ada
export async function updateEventNotulensi(req, res) {
  const { id } = req.params;
  if (!UUID_RE.test(id)) return res.status(400).json({ error: 'ID acara tidak valid.' });
  const { notulensiUrl, isPublic } = req.body || {};

  if (notulensiUrl !== undefined) {
    if (!/^\/uploads\/(notulensi\/)?[A-Za-z0-9][A-Za-z0-9._-]*$/.test(notulensiUrl) || notulensiUrl.includes('..')) {
      return res.status(400).json({ error: 'File notulensi tidak valid, upload ulang.' });
    }
    const { rowCount } = await query(
      `UPDATE events
       SET notulensi_url = $1, notulensi_uploaded_at = now(),
           notulensi_is_public = COALESCE($3::boolean, false)
       WHERE id = $2`,
      [notulensiUrl, id, typeof isPublic === 'boolean' ? isPublic : null]
    );
    if (rowCount === 0) return res.status(404).json({ error: 'Acara tidak ditemukan.' });
    return res.json({ message: 'Notulensi berhasil diupload.' });
  }

  if (typeof isPublic === 'boolean') {
    const { rowCount } = await query(
      `UPDATE events SET notulensi_is_public = $1 WHERE id = $2 AND notulensi_url IS NOT NULL`,
      [isPublic, id]
    );
    if (rowCount === 0) return res.status(404).json({ error: 'Acara belum punya notulensi.' });
    return res.json({ message: isPublic ? 'Notulensi sekarang publik.' : 'Notulensi sekarang hanya untuk anggota.' });
  }

  return res.status(400).json({ error: 'File notulensi atau status publik wajib diisi.' });
}

// GET /events/notulensi/public  (tanpa login) - hanya notulensi yang ditandai publik
export async function listPublicNotulensi(req, res) {
  const { rows } = await query(
    `SELECT id, title, event_date, location, notulensi_uploaded_at
     FROM events
     WHERE notulensi_url IS NOT NULL AND notulensi_is_public = true
     ORDER BY event_date DESC`
  );
  res.json({ notulensi: rows });
}

// GET /events/:id/notulensi/file
// Publik: siapa saja boleh. Privat: harus login (anggota). Berkas di folder terlindung hanya keluar lewat sini.
export async function getNotulensiFile(req, res) {
  const { id } = req.params;
  if (!UUID_RE.test(id)) return res.status(400).json({ error: 'ID acara tidak valid.' });

  const { rows } = await query(
    `SELECT notulensi_url, notulensi_is_public FROM events WHERE id = $1`,
    [id]
  );
  const ev = rows[0];
  if (!ev || !ev.notulensi_url) return res.status(404).json({ error: 'Notulensi tidak ditemukan.' });

  if (!ev.notulensi_is_public) {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    try {
      jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      return res.status(401).json({ error: 'Notulensi ini hanya untuk anggota. Silakan login dulu.' });
    }
  }

  const uploadDir = path.resolve(process.env.UPLOAD_DIR || './uploads');
  const name = path.basename(ev.notulensi_url);
  const protectedPath = path.join(uploadDir, 'notulensi', name);
  const legacyPath = path.join(uploadDir, name); // berkas lama (sebelum folder terlindung)
  const filePath = ev.notulensi_url.startsWith('/uploads/notulensi/') ? protectedPath : legacyPath;

  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'Berkas notulensi tidak ada di server. Hubungi admin untuk upload ulang.' });
  }
  res.setHeader('Cache-Control', ev.notulensi_is_public ? 'public, max-age=300' : 'private, no-store');
  res.sendFile(filePath);
}

// GET /events/public/:id  (tanpa requireAuth - buat halaman promosi yang bisa dishare ke luar)
export async function getPublicEvent(req, res) {
  const { id } = req.params;
  const { rows } = await query(
    `SELECT id, title, description, event_date, location FROM events
     WHERE id = $1 AND is_public = true`,
    [id]
  );

  if (rows.length === 0) {
    return res.status(404).json({ error: 'Event tidak ditemukan atau bukan event publik.' });
  }

  res.json({ event: rows[0] });
}

// POST /events/:id/register
// Inti dari gating: cek SEMUA unit usaha milik owner ini lunas dulu, baru generate QR.
export async function registerForEvent(req, res) {
  const { id: eventId } = req.params;
  const ownerId = req.ownerId;

  const { rows: ev } = await query(
    `SELECT id, event_date, requires_paid_membership FROM events WHERE id = $1`,
    [eventId]
  );
  if (ev.length === 0) return res.status(404).json({ error: 'Acara tidak ditemukan.' });

  // Kalau sudah terdaftar, tampilkan lagi QR yang sama (QR baru tidak akan dikenali saat check-in).
  const { rows: existing } = await query(
    `SELECT qr_code FROM event_registrations WHERE event_id = $1 AND owner_id = $2`,
    [eventId, ownerId]
  );
  if (existing.length > 0) {
    const qrImage = await QRCode.toDataURL(existing[0].qr_code);
    return res.json({ message: 'Kamu sudah terdaftar.', qrImage });
  }

  if (new Date(ev[0].event_date).getTime() < Date.now()) {
    return res.status(400).json({ error: 'Acara ini sudah lewat, konfirmasi kehadiran sudah ditutup.' });
  }

  if (ev[0].requires_paid_membership) {
    const { rows: unpaidUnits } = await query(
      `SELECT bu.business_name, iuran_due(mp.id, bu.id) AS amount_due,
              COALESCE(SUM(p.amount) FILTER (WHERE p.status = 'verified'), 0) AS paid
       FROM business_units bu
       CROSS JOIN membership_periods mp
       LEFT JOIN payments p ON p.business_unit_id = bu.id AND p.period_id = mp.id
       WHERE bu.owner_id = $1 AND mp.end_date >= now()
       GROUP BY bu.id, bu.business_name, mp.id, bu.standard_amount_due
       HAVING COALESCE(SUM(p.amount) FILTER (WHERE p.status = 'verified'), 0) < iuran_due(mp.id, bu.id)`,
      [ownerId]
    );

    if (unpaidUnits.length > 0) {
      return res.status(402).json({
        error: 'Masih ada unit usaha yang belum lunas iuran.',
        unpaidUnits,
      });
    }
  }

  const qrToken = randomUUID();
  const { rows: ins } = await query(
    `INSERT INTO event_registrations (event_id, owner_id, qr_code)
     VALUES ($1, $2, $3)
     ON CONFLICT (event_id, owner_id) DO UPDATE SET event_id = EXCLUDED.event_id
     RETURNING qr_code`,
    [eventId, ownerId, qrToken]
  );

  const qrImage = await QRCode.toDataURL(ins[0].qr_code);
  res.json({ message: 'Berhasil mendaftar.', qrImage });
}

// POST /events/checkin  { qrCode }  (dipakai panitia)
export async function checkinByQr(req, res) {
  const { qrCode } = req.body;

  const { rows } = await query(
    `SELECT er.id, o.full_name FROM event_registrations er
     JOIN owners o ON o.id = er.owner_id
     WHERE er.qr_code = $1 AND er.status != 'checked_in'`,
    [qrCode]
  );

  if (rows.length === 0) {
    return res.status(404).json({ error: 'QR tidak valid atau sudah check-in sebelumnya.' });
  }

  await query(`UPDATE event_registrations SET status = 'checked_in' WHERE id = $1`, [rows[0].id]);
  await query(`INSERT INTO event_checkins (registration_id, checked_in_by) VALUES ($1, $2)`, [
    rows[0].id,
    req.ownerId,
  ]);

  res.json({ message: `Check-in berhasil untuk ${rows[0].full_name}.` });
}

// POST /events/:id/feedback  { rating, comment }
export async function submitFeedback(req, res) {
  const { id: eventId } = req.params;
  const rating = Number(req.body.rating);
  const comment = (req.body.comment || '').toString().slice(0, 1000);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return res.status(400).json({ error: 'Pilih nilai bintang 1 sampai 5.' });

  const { rows } = await query(
    `SELECT id FROM event_registrations WHERE event_id = $1 AND owner_id = $2`,
    [eventId, req.ownerId]
  );
  if (rows.length === 0) return res.status(404).json({ error: 'Kamu belum terdaftar di acara ini.' });

  const { rows: dup } = await query(`SELECT 1 FROM event_feedback WHERE registration_id = $1`, [rows[0].id]);
  if (dup.length > 0) return res.status(409).json({ error: 'Kamu sudah mengirim masukan untuk acara ini.' });

  await query(
    `INSERT INTO event_feedback (registration_id, rating, comment) VALUES ($1, $2, $3)`,
    [rows[0].id, rating, comment]
  );

  res.json({ message: 'Terima kasih atas masukanmu.' });
}

// POST /events  (admin only)  { title, description, eventDate, location, requiresPaidMembership, isPublic }
export async function createEventAdmin(req, res) {
  const { title, description, eventDate, location, requiresPaidMembership, isPublic } = req.body;
  if (!title || !eventDate) return res.status(400).json({ error: 'Judul dan tanggal wajib diisi.' });

  const { rows } = await query(
    `INSERT INTO events (title, description, event_date, location, requires_paid_membership, is_public, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
    [title, description || null, eventDate, location || null, requiresPaidMembership !== false, !!isPublic, req.ownerId]
  );

  res.json({ message: 'Acara berhasil dibuat.', eventId: rows[0].id });
}
