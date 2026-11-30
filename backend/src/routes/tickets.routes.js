import { Router } from 'express';
import { createTicket, getTicketPublic, replyTicketPublic } from '../controllers/tickets.controller.js';

// Tanpa login: tamu dan anggota yang lupa password pun bisa meninggalkan pesan.
const router = Router();
const safe = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
router.post('/', safe(createTicket));
router.get('/:token', safe(getTicketPublic));
router.post('/:token/reply', safe(replyTicketPublic));
export default router;
