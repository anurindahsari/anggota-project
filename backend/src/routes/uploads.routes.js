import { Router } from 'express';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { uploadProof, uploadNotulensi } from '../middleware/upload.js';

const router = Router();

// POST /uploads/proof  (multipart/form-data, field name: "file")
// Dipanggil terpisah dari POST /payments/manual - upload dulu, baru kirim proofUrl
// yang dibalikin ke endpoint payments/manual.
router.post('/proof', requireAuth, uploadProof.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Tidak ada file yang diupload.' });
  res.json({ url: `/uploads/${req.file.filename}` });
});

// POST /uploads-api/notulensi  (admin) - berkas notulensi, disimpan di folder terlindung
router.post('/notulensi', requireAuth, requireAdmin, uploadNotulensi.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Tidak ada file yang diupload.' });
  res.json({ url: `/uploads/notulensi/${req.file.filename}` });
});

export default router;
