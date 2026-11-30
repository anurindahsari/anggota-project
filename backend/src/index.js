import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';

import authRoutes from './routes/auth.routes.js';
import ownersRoutes from './routes/owners.routes.js';
import paymentsRoutes from './routes/payments.routes.js';
import eventsRoutes from './routes/events.routes.js';
import blastRoutes from './routes/blast.routes.js';
import adminRoutes from './routes/admin.routes.js';
import uploadsRoutes from './routes/uploads.routes.js';
import ticketsRoutes from './routes/tickets.routes.js';
import galleryRoutes from './routes/gallery.routes.js';
import notificationsRoutes from './routes/notifications.routes.js';
import { runMigrations } from './db/migrate.js';

dotenv.config();

// Express 4 tidak menangkap error dari handler async. Tanpa pengaman ini, satu query yang gagal
// di rute mana pun (misal tabel belum ada) mematikan seluruh server untuk semua pengguna.
// Sekarang error dicatat di log dan server tetap hidup; request yang bermasalah saja yang gagal.
process.on('unhandledRejection', (err) => console.error('[unhandledRejection]', err));
process.on('uncaughtException', (err) => console.error('[uncaughtException]', err));

const app = express();
app.set('trust proxy', 1);   // di belakang proxy Railway: req.ip = alamat pengunjung sebenarnya
app.use(cors({ exposedHeaders: ['Content-Disposition'] }));
app.use(express.json());

app.use('/auth', authRoutes);
app.use('/owners', ownersRoutes);
app.use('/payments', paymentsRoutes);
app.use('/events', eventsRoutes);
app.use('/blast', blastRoutes);
app.use('/admin', adminRoutes);
app.use('/uploads-api', uploadsRoutes);
app.use('/gallery', galleryRoutes);
app.use('/notifications', notificationsRoutes);
app.use('/tickets', ticketsRoutes);
// Folder notulensi tidak boleh dibuka langsung; hanya lewat /events/:id/notulensi/file.
app.use('/uploads/notulensi', (req, res) => res.status(404).json({ error: 'Tidak ditemukan.' }));
app.use('/uploads', express.static(process.env.UPLOAD_DIR || './uploads'));

app.get('/', (req, res) => res.json({ status: 'ok' }));

// Error dari upload (format salah, file terlalu besar) dibalas JSON yang bisa ditampilkan di layar,
// bukan halaman HTML bawaan Express.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'Ukuran file terlalu besar.' });
  if (err.status === 400) return res.status(400).json({ error: err.message });
  if (err.name === 'MulterError' || /^Format /.test(err.message || '')) return res.status(400).json({ error: err.message });
  console.error('[error]', err);
  res.status(500).json({ error: 'Terjadi kesalahan di server, coba lagi.' });
});

const port = process.env.PORT || 4000;
// Migrasi dijalankan dulu supaya kolom/tabel baru pasti ada sebelum request pertama masuk.
// Kalau gagal total pun, backend tetap dinyalakan agar fitur lain tidak ikut mati.
runMigrations()
  .catch((err) => console.error('[migrate] error tak terduga:', err))
  .finally(() => {
    app.listen(port, () => console.log(`Backend jalan di http://localhost:${port}`));
  });
