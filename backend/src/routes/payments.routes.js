import { Router } from 'express';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import {
  createIntentHandler,
  submitManualProofHandler,
  approveManualPaymentHandler,
  rejectManualPaymentHandler,
  listPendingPaymentsHandler,
  listRecentPaymentsHandler,
} from '../controllers/payments.controller.js';

// Pembayaran lewat transfer manual + verifikasi admin. Jalur Midtrans (charge & webhook)
// sudah tidak dipakai dan dilepas dari router.
const router = Router();
router.post('/intent', requireAuth, createIntentHandler);
router.post('/manual', requireAuth, submitManualProofHandler);
router.get('/pending', requireAuth, requireAdmin, listPendingPaymentsHandler);
router.get('/recent', requireAuth, requireAdmin, listRecentPaymentsHandler);
router.post('/:id/approve', requireAuth, requireAdmin, approveManualPaymentHandler);
router.post('/:id/reject', requireAuth, requireAdmin, rejectManualPaymentHandler);

export default router;
