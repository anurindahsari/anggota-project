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

  // --- Iuran per bulan: tarif awal + sampai 2 perubahan (nominal dan bulan mulai berlaku) ---
  // monthly_amount kosong = pakai amount_due yang sudah ada sebagai tarif per bulan.
  `ALTER TABLE membership_periods ADD COLUMN IF NOT EXISTS monthly_amount NUMERIC(12,2)`,
  `ALTER TABLE membership_periods ADD COLUMN IF NOT EXISTS change1_amount NUMERIC(12,2)`,
  `ALTER TABLE membership_periods ADD COLUMN IF NOT EXISTS change1_from DATE`,
  `ALTER TABLE membership_periods ADD COLUMN IF NOT EXISTS change2_amount NUMERIC(12,2)`,
  `ALTER TABLE membership_periods ADD COLUMN IF NOT EXISTS change2_from DATE`,
  // Satu-satunya tempat aturan 'iuran yang seharusnya sudah dibayar sampai bulan ini' dihitung.
  // Dihitung dari bulan pertama periode sampai bulan berjalan (WIB), minimal 1 bulan, maksimal sampai akhir periode.
  // p_unit_amount = tarif khusus satu unit (bu.standard_amount_due); kalau ada, tarif perubahan tidak dipakai untuk unit itu.
  `CREATE OR REPLACE FUNCTION iuran_due(p_period UUID, p_unit_amount NUMERIC) RETURNS NUMERIC AS $$
     SELECT COALESCE(SUM(
       CASE
         WHEN p_unit_amount IS NOT NULL THEN p_unit_amount
         WHEN mp.change2_amount IS NOT NULL AND mp.change2_from IS NOT NULL AND m.d >= date_trunc('month', mp.change2_from) THEN mp.change2_amount
         WHEN mp.change1_amount IS NOT NULL AND mp.change1_from IS NOT NULL AND m.d >= date_trunc('month', mp.change1_from) THEN mp.change1_amount
         ELSE COALESCE(mp.monthly_amount, mp.amount_due)
       END), 0)
     FROM membership_periods mp
     CROSS JOIN LATERAL generate_series(
       date_trunc('month', mp.start_date),
       GREATEST(date_trunc('month', mp.start_date),
                LEAST(date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta'), date_trunc('month', mp.end_date))),
       interval '1 month') AS m(d)
     WHERE mp.id = p_period
   $$ LANGUAGE sql STABLE`,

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

export async function runMigrations() {
  for (const sql of STEPS) {
    try {
      await query(sql);
    } catch (err) {
      console.error('[migrate] gagal:', sql.replace(/\s+/g, ' ').slice(0, 90), '→', err.message);
    }
  }
  console.log('[migrate] selesai');
}
