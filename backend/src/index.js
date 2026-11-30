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
app.use(cors());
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
app.use('/uploads', express.static(process.env.UPLOAD_DIR || './uploads'));

app.get('/', (req, res) => res.json({ status: 'ok' }));

const port = process.env.PORT || 4000;
// Migrasi dijalankan dulu supaya kolom/tabel baru pasti ada sebelum request pertama masuk.
// Kalau gagal total pun, backend tetap dinyalakan agar fitur lain tidak ikut mati.
runMigrations()
  .catch((err) => console.error('[migrate] error tak terduga:', err))
  .finally(() => {
    app.listen(port, () => console.log(`Backend jalan di http://localhost:${port}`));
  });
