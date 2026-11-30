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
