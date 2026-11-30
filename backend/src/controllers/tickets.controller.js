import crypto from 'crypto';
import { query } from '../config/db.js';
import { normalizePhone } from '../utils/phone.js';
import { sendWhatsApp } from '../services/wa.service.js';

// Pesan dari anggota/tamu lewat web (pertanyaan, masukan, kendala). Jawaban ditulis admin di web;
// WhatsApp hanya dipakai untuk memberi tahu bahwa pesan diterima dan sudah dijawab.
export const CATEGORIES = { pertanyaan: 'Pertanyaan', masukan: 'Masukan atau saran', kendala: 'Kendala di situs', iuran: 'Iuran dan pembayaran', lainnya: 'Lainnya' };
const STATUSES = ['baru', 'diproses', 'selesai'];
const APP_URL = () => (process.env.APP_URL || 'https://www.hiswanamigassby.com').replace(/\/$/, '');
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => 'P-' + Array.from({ length: 5 }, () => CODE_CHARS[crypto.randomInt(CODE_CHARS.length)]).join('');
const trackUrl = (token) => `${APP_URL()}/pesan/${token}`;

// Batas per alamat IP (di memori, cukup untuk satu server): 10 pesan per jam.
const hits = new Map();
function ipLimited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 3600_000);
  list.push(now); hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > 10;
}

// POST /tickets  { name, phone, businessName, category, message, website(honeypot) }
export async function createTicket(req, res) {
  const b = req.body || {};
  if (b.website) return res.status(201).json({ code: 'P-XXXXX', token: 'x' });   // bot: pura-pura berhasil
  if (ipLimited(req.ip)) return res.status(429).json({ error: 'Terlalu banyak pesan dalam waktu singkat. Coba lagi satu jam lagi.' });

  const name = String(b.name || '').trim().slice(0, 150);
  const phone = normalizePhone(b.phone);
  const businessName = String(b.businessName || '').trim().slice(0, 200);
  const category = CATEGORIES[b.category] ? b.category : 'pertanyaan';
  const message = String(b.message || '').trim();
  if (name.length < 2) return res.status(400).json({ error: 'Nama wajib diisi.' });
  if (!phone) return res.status(400).json({ error: 'Nomor WhatsApp belum benar. Contoh: 0812 3456 7890.' });
  if (businessName.length < 2) return res.status(400).json({ error: 'Nama badan usaha wajib diisi.' });
  if (message.length < 10) return res.status(400).json({ error: 'Tulis pesan minimal 10 huruf supaya kami paham maksudnya.' });
  if (message.length > 2000) return res.status(400).json({ error: 'Pesan terlalu panjang (maksimal 2000 huruf).' });

  const recent = (await query(`SELECT COUNT(*)::int AS n FROM tickets WHERE phone = $1 AND created_at > now() - interval '1 hour'`, [phone])).rows[0].n;
  if (recent >= 5) return res.status(429).json({ error: 'Pesan dari nomor ini sudah banyak dalam satu jam terakhir. Tunggu jawaban kami dulu.' });

  const token = crypto.randomBytes(18).toString('base64url');
  let ticket;
  for (let i = 0; i < 5 && !ticket; i++) {
    try {
      ticket = (await query(
        `INSERT INTO tickets (code, token, name, phone, business_name, category) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id, code, token`,
        [newCode(), token, name, phone, businessName, category]
      )).rows[0];
    } catch (e) { if (e.code !== '23505') throw e; }
  }
  if (!ticket) return res.status(500).json({ error: 'Pesan belum bisa disimpan. Coba lagi.' });
  await query(`INSERT INTO ticket_messages (ticket_id, author, body) VALUES ($1,'user',$2)`, [ticket.id, message]);

  // Beri tahu admin lewat notifikasi di situs (lencana di dashboard), dan kirim tanda terima ke pengirim.
  sendWhatsApp(phone, `Yth. ${name},\n\nPesan Anda sudah kami terima dengan kode ${ticket.code}. Sekretariat Hiswana Migas DPC Surabaya akan menjawab di web, dan kami kabari lewat WhatsApp ini bila sudah ada jawaban.\n\nPantau pesan Anda di:\n${trackUrl(ticket.token)}`).catch(() => {});
  res.status(201).json({ code: ticket.code, token: ticket.token });
}

const publicTicket = async (token) => {
  const t = (await query(`SELECT id, code, name, business_name, category, status, created_at FROM tickets WHERE token = $1`, [token])).rows[0];
  if (!t) return null;
  const messages = (await query(`SELECT author, body, created_at FROM ticket_messages WHERE ticket_id = $1 ORDER BY created_at, id`, [t.id])).rows;
  return { ...t, category_label: CATEGORIES[t.category], messages };
};

// GET /tickets/:token  (tautan rahasia, tanpa login)
export async function getTicketPublic(req, res) {
  const t = await publicTicket(req.params.token);
  if (!t) return res.status(404).json({ error: 'Pesan tidak ditemukan. Periksa kembali tautannya.' });
  delete t.id;
  res.json({ ticket: t });
}

// POST /tickets/:token/reply { message }  (pengirim menambah keterangan)
export async function replyTicketPublic(req, res) {
  const t = (await query(`SELECT id, status FROM tickets WHERE token = $1`, [req.params.token])).rows[0];
  if (!t) return res.status(404).json({ error: 'Pesan tidak ditemukan.' });
  const message = String(req.body.message || '').trim();
  if (message.length < 2) return res.status(400).json({ error: 'Tulis pesannya dulu.' });
  if (message.length > 2000) return res.status(400).json({ error: 'Pesan terlalu panjang (maksimal 2000 huruf).' });
  const n = (await query(`SELECT COUNT(*)::int AS n FROM ticket_messages WHERE ticket_id = $1 AND author = 'user'`, [t.id])).rows[0].n;
  if (n >= 12) return res.status(429).json({ error: 'Sudah banyak pesan di percakapan ini. Mohon tunggu jawaban sekretariat.' });
  await query(`INSERT INTO ticket_messages (ticket_id, author, body) VALUES ($1,'user',$2)`, [t.id, message]);
  await query(`UPDATE tickets SET status = 'baru', updated_at = now() WHERE id = $1`, [t.id]);
  res.status(201).json({ message: 'Pesan tambahan terkirim.' });
}

// ---------------- Admin ----------------
// GET /admin/tickets?status=baru|diproses|selesai|semua&q=
export async function listTicketsAdmin(req, res) {
  const status = STATUSES.includes(req.query.status) ? req.query.status : null;
  const q = String(req.query.q || '').trim();
  const params = [status, q ? `%${q}%` : null];
  const { rows } = await query(
    `SELECT t.id, t.code, t.name, t.phone, t.business_name, t.category, t.status, t.created_at, t.updated_at,
            (SELECT body FROM ticket_messages m WHERE m.ticket_id = t.id ORDER BY m.created_at DESC, m.id DESC LIMIT 1) AS last_body,
            (SELECT author FROM ticket_messages m WHERE m.ticket_id = t.id ORDER BY m.created_at DESC, m.id DESC LIMIT 1) AS last_author
     FROM tickets t
     WHERE ($1::text IS NULL OR t.status = $1)
       AND ($2::text IS NULL OR t.name ILIKE $2 OR t.business_name ILIKE $2 OR t.code ILIKE $2 OR t.phone ILIKE $2 OR EXISTS (SELECT 1 FROM ticket_messages m WHERE m.ticket_id = t.id AND m.body ILIKE $2))
     ORDER BY (t.status = 'selesai'), t.updated_at DESC LIMIT 200`,
    params
  );
  const counts = (await query(`SELECT status, COUNT(*)::int AS n FROM tickets GROUP BY status`)).rows;
  const c = { baru: 0, diproses: 0, selesai: 0 };
  counts.forEach((r) => { c[r.status] = r.n; });
  res.json({ tickets: rows.map((r) => ({ ...r, category_label: CATEGORIES[r.category] })), counts: c });
}

// GET /admin/tickets/:id
export async function getTicketAdmin(req, res) {
  const t = (await query(`SELECT * FROM tickets WHERE id = $1`, [req.params.id])).rows[0];
  if (!t) return res.status(404).json({ error: 'Pesan tidak ditemukan.' });
  const messages = (await query(
    `SELECT m.author, m.body, m.created_at, o.full_name AS admin_name FROM ticket_messages m LEFT JOIN owners o ON o.id = m.author_id WHERE m.ticket_id = $1 ORDER BY m.created_at, m.id`, [t.id])).rows;
  // Cocokkan dengan data anggota supaya admin langsung tahu siapa pengirimnya.
  const member = (await query(
    `SELECT o.id, o.full_name, (SELECT string_agg(bu.business_name, ', ') FROM business_units bu WHERE bu.owner_id = o.id) AS units FROM owners o WHERE o.phone = $1`, [t.phone])).rows[0] || null;
  res.json({ ticket: { ...t, token: undefined, category_label: CATEGORIES[t.category] }, messages, member });
}

// POST /admin/tickets/:id/reply { message, status }
export async function replyTicketAdmin(req, res) {
  const t = (await query(`SELECT id, code, name, phone, token FROM tickets WHERE id = $1`, [req.params.id])).rows[0];
  if (!t) return res.status(404).json({ error: 'Pesan tidak ditemukan.' });
  const message = String(req.body.message || '').trim();
  if (message.length < 2) return res.status(400).json({ error: 'Tulis jawabannya dulu.' });
  if (message.length > 3000) return res.status(400).json({ error: 'Jawaban terlalu panjang (maksimal 3000 huruf).' });
  const status = req.body.status === 'selesai' ? 'selesai' : 'diproses';
  await query(`INSERT INTO ticket_messages (ticket_id, author, author_id, body) VALUES ($1,'admin',$2,$3)`, [t.id, req.ownerId, message]);
  await query(`UPDATE tickets SET status = $2, updated_at = now() WHERE id = $1`, [t.id, status]);
  const waSent = await sendWhatsApp(t.phone, `Yth. ${t.name},\n\nPesan Anda (${t.code}) sudah dijawab sekretariat Hiswana Migas DPC Surabaya. Baca jawabannya di:\n${trackUrl(t.token)}`);
  res.json({ message: waSent ? 'Jawaban terkirim, pengirim sudah diberi tahu lewat WhatsApp.' : 'Jawaban tersimpan, tetapi pemberitahuan WhatsApp gagal. Pengirim tetap bisa membukanya lewat tautan pesan.', waSent });
}

// PATCH /admin/tickets/:id { status }
export async function setTicketStatus(req, res) {
  if (!STATUSES.includes(req.body.status)) return res.status(400).json({ error: 'Status tidak dikenal.' });
  const r = await query(`UPDATE tickets SET status = $2, updated_at = now() WHERE id = $1 RETURNING id`, [req.params.id, req.body.status]);
  if (!r.rows[0]) return res.status(404).json({ error: 'Pesan tidak ditemukan.' });
  res.json({ message: 'Status diperbarui.' });
}
