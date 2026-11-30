import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { query } from '../config/db.js';

// Migrasi ringan yang aman dijalankan berulang (idempotent). Dipanggil sekali saat backend start,
// jadi tidak perlu lagi mengetik SQL manual di Railway setiap ada kolom baru.
// Tiap perintah dibungkus sendiri: kalau satu gagal (misal data lama bentrok dengan indeks),
// error-nya dicatat dan yang lain tetap jalan, supaya backend tidak ikut mati.
const STEPS = [
  // --- Verifikasi pembayaran transfer: kode unik, bukti, penolakan ---
  `ALTER TABLE payments ADD COLUMN IF NOT EXISTS unique_code INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE payments ADD COLUMN IF NOT EXISTS proof_hash VARCHAR(64)`,
  `ALTER TABLE payments ADD COLUMN IF NOT EXISTS reject_reason TEXT`,
  `ALTER TABLE payments ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ`,
  `ALTER TABLE payments ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ`,
  `CREATE INDEX IF NOT EXISTS idx_payments_proof_hash ON payments(proof_hash) WHERE proof_hash IS NOT NULL`,
  // Satu total transfer (iuran + kode unik) hanya boleh dipegang satu pembayaran yang masih terbuka.
  `CREATE UNIQUE INDEX IF NOT EXISTS uq_payments_open_total
     ON payments ((amount + unique_code))
     WHERE status IN ('awaiting','pending') AND unique_code > 0`,
  // Satu unit + periode hanya boleh punya satu pembayaran terbuka dalam satu waktu.
  `CREATE UNIQUE INDEX IF NOT EXISTS uq_payments_open_unit_period
     ON payments (business_unit_id, period_id)
     WHERE status IN ('awaiting','pending')`,

  // --- Notulensi: publik (semua orang) atau privat (hanya anggota yang login) ---
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS notulensi_is_public BOOLEAN NOT NULL DEFAULT false`,

  // --- Riwayat perubahan (audit_logs): catatan, kelompok impor, dan unit terkait ---
  `ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS note TEXT`,
  `ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS batch_id UUID`,
  `ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS unit_id UUID`,
  `CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC)`,

  // --- Iuran per bulan, per unit usaha ---
  // Total iuran setahun per unit = standard_amount_due (atau amount_due periode kalau kosong). Per bulan = total / 12.
  // Tiap unit bisa punya sampai 2 perubahan tarif per bulan: nominal baru + bulan mulai berlaku.
  `ALTER TABLE business_units ADD COLUMN IF NOT EXISTS rate1_amount NUMERIC(12,2)`,
  `ALTER TABLE business_units ADD COLUMN IF NOT EXISTS rate1_from DATE`,
  `ALTER TABLE business_units ADD COLUMN IF NOT EXISTS rate2_amount NUMERIC(12,2)`,
  `ALTER TABLE business_units ADD COLUMN IF NOT EXISTS rate2_from DATE`,
  `ALTER TABLE owners ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT false`,
  `DROP FUNCTION IF EXISTS iuran_due(UUID, NUMERIC)`,
  // Satu-satunya tempat aturan 'iuran yang seharusnya sudah dibayar sampai bulan ini' dihitung.
  // Dihitung dari bulan pertama periode sampai bulan berjalan (WIB), minimal 1 bulan, maksimal sampai akhir periode.
  `CREATE OR REPLACE FUNCTION iuran_due(p_period UUID, p_unit UUID) RETURNS NUMERIC AS $$
     SELECT COALESCE(SUM(
       CASE
         WHEN bu.rate2_amount IS NOT NULL AND bu.rate2_from IS NOT NULL AND m.d >= date_trunc('month', bu.rate2_from) THEN bu.rate2_amount
         WHEN bu.rate1_amount IS NOT NULL AND bu.rate1_from IS NOT NULL AND m.d >= date_trunc('month', bu.rate1_from) THEN bu.rate1_amount
         ELSE ROUND(COALESCE(bu.standard_amount_due, mp.amount_due) / 12.0, 0)
       END), 0)
     FROM membership_periods mp
     CROSS JOIN business_units bu
     CROSS JOIN LATERAL generate_series(
       date_trunc('month', mp.start_date),
       GREATEST(date_trunc('month', mp.start_date),
                LEAST(date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta'), date_trunc('month', mp.end_date))),
       interval '1 month') AS m(d)
     WHERE mp.id = p_period AND bu.id = p_unit
   $$ LANGUAGE sql STABLE`,

  `ALTER TABLE payments ADD COLUMN IF NOT EXISTS note TEXT`,

  // --- Pesan dari anggota/tamu (pertanyaan, masukan, kendala) ---
  `CREATE TABLE IF NOT EXISTS tickets (
     id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
     code VARCHAR(12) NOT NULL UNIQUE,
     token VARCHAR(40) NOT NULL UNIQUE,
     name VARCHAR(150) NOT NULL,
     phone VARCHAR(20) NOT NULL,
     business_name VARCHAR(200),
     category VARCHAR(20) NOT NULL DEFAULT 'pertanyaan',
     status VARCHAR(12) NOT NULL DEFAULT 'baru',
     created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
     updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(status, updated_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_tickets_phone ON tickets(phone, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS ticket_messages (
     id BIGSERIAL PRIMARY KEY,
     ticket_id UUID NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
     author VARCHAR(8) NOT NULL,
     author_id UUID REFERENCES owners(id),
     body TEXT NOT NULL,
     created_at TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS idx_ticket_messages_ticket ON ticket_messages(ticket_id, created_at)`,

  // --- Catatan pengingat iuran yang sudah dikirim (supaya orang yang sama tidak diingatkan terlalu sering) ---
  `CREATE TABLE IF NOT EXISTS payment_reminders (
     id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
     owner_id UUID NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
     period_id UUID NOT NULL REFERENCES membership_periods(id) ON DELETE CASCADE,
     tone VARCHAR(10) NOT NULL DEFAULT 'ramah',
     sent_by UUID REFERENCES owners(id),
     sent_at TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS idx_payment_reminders_owner ON payment_reminders(owner_id, period_id, sent_at DESC)`,

  // --- Notifikasi di dashboard ---
  `CREATE TABLE IF NOT EXISTS notifications (
     id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
     owner_id UUID NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
     type VARCHAR(40) NOT NULL,
     title VARCHAR(200) NOT NULL,
     body TEXT,
     link VARCHAR(300),
     read_at TIMESTAMPTZ,
     created_at TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS idx_notifications_owner ON notifications(owner_id, created_at DESC)`,
];

// Satu kali: jadikan 6282132447428 (Putri) admin. Hanya jalan kalau nomor itu belum admin,
// jadi aman dijalankan tiap deploy. Akun wajib ganti password saat login pertama.
async function ensureExtraAdmin() {
  const phone = '6282132447428';
  const { rows } = await query('SELECT id, role, password_hash FROM owners WHERE phone = $1', [phone]);
  if (rows[0] && rows[0].role === 'admin') return;
  if (rows[0]) {
    await query(`UPDATE owners SET role = 'admin', status = 'active', must_change_password = true, updated_at = now() WHERE id = $1`, [rows[0].id]);
    console.log(`[admin] ${phone} dinaikkan jadi admin, wajib ganti password saat login berikutnya.`);
    return;
  }
  const temp = crypto.randomBytes(6).toString('base64url');
  const hash = await bcrypt.hash(temp, 10);
  await query(
    `INSERT INTO owners (full_name, phone, role, status, password_hash, must_change_password) VALUES ('Putri', $1, 'admin', 'active', $2, true)`,
    [phone, hash]
  );
  console.log(`[admin] Akun admin baru dibuat untuk ${phone}. PASSWORD SEMENTARA (tampil sekali ini saja): ${temp}`);
}

export async function runMigrations() {
  for (const sql of STEPS) {
    try {
      await query(sql);
    } catch (err) {
      console.error('[migrate] gagal:', sql.replace(/\s+/g, ' ').slice(0, 90), '→', err.message);
    }
  }
  try { await ensureExtraAdmin(); } catch (err) { console.error('[admin] gagal:', err.message); }
  console.log('[migrate] selesai');
}
