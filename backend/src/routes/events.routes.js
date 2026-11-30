import { Router } from 'express';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import {
  listUpcomingEvents,
  listPastEvents,
  getPublicEvent,
  registerForEvent,
  checkinByQr,
  submitFeedback,
  createEventAdmin,
  updateEventNotulensi,
  markNotulensiRead,
  listPublicNotulensi,
  getNotulensiFile,
} from '../controllers/events.controller.js';

const router = Router();
router.get('/upcoming', requireAuth, listUpcomingEvents); // privat - anggota saja
router.get('/past', requireAuth, listPastEvents);
router.get('/notulensi/public', listPublicNotulensi); // tanpa login: hanya notulensi yang ditandai publik
router.get('/:id/notulensi/file', getNotulensiFile); // cek publik/privat di dalam handler
router.post('/:id/notulensi/read', requireAuth, markNotulensiRead);
router.patch('/:id/notulensi', requireAuth, requireAdmin, updateEventNotulensi);
router.post('/', requireAuth, requireAdmin, createEventAdmin);
router.get('/public/:id', getPublicEvent); // tanpa requireAuth, sengaja bisa diakses siapa saja
router.post('/:id/register', requireAuth, registerForEvent);
router.post('/checkin', requireAuth, requireAdmin, checkinByQr);
router.post('/:id/feedback', requireAuth, submitFeedback);

export default router;
