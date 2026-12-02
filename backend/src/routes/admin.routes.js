import { Router } from 'express';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import {
  getDashboardSummary,
  getFlaggedData,
  exportPaymentsCsv,
  listOwnersAdmin,
  updateOwnerAdmin,
  updateBusinessUnitAdmin,
  getBusinessUnitBreakdown,
  createOwnerAdmin,
  createUnitAdmin,
  resetOwnerPassword,
  bulkResetPasswords,
} from '../controllers/admin.controller.js';
import { listAttendees, exportAttendees, manualCheckin, undoCheckin, unitStatus, recordManualPayment, listManualPayments, cancelManualPayment } from '../controllers/manual.controller.js';
import { listVariants, mergeVariants, downloadBackup, storageCheck } from '../controllers/tidy.controller.js';
import { listTicketsAdmin, getTicketAdmin, replyTicketAdmin, setTicketStatus } from '../controllers/tickets.controller.js';
import { getPaymentStats, listPaymentUnits, exportPaymentUnits, remindUnpaid } from '../controllers/paystats.controller.js';
import { uploadReportFile, listPeriods, downloadReport, previewImport, applyImport, listHistory } from '../controllers/report.controller.js';

import { listTestData, deleteTestData } from '../controllers/testdata.controller.js';

const router = Router();
router.get('/summary', requireAuth, requireAdmin, getDashboardSummary);
router.get('/payment-stats', requireAuth, requireAdmin, getPaymentStats);
router.get('/payment-stats/units', requireAuth, requireAdmin, listPaymentUnits);
router.get('/payment-stats/units.xlsx', requireAuth, requireAdmin, exportPaymentUnits);
router.post('/payment-stats/remind', requireAuth, requireAdmin, remindUnpaid);
router.get('/events/:id/attendees', requireAuth, requireAdmin, listAttendees);
router.get('/events/:id/attendees.xlsx', requireAuth, requireAdmin, exportAttendees);
router.post('/events/:id/attendees/:regId/checkin', requireAuth, requireAdmin, manualCheckin);
router.delete('/events/:id/attendees/:regId/checkin', requireAuth, requireAdmin, undoCheckin);
router.get('/payments/unit-status', requireAuth, requireAdmin, unitStatus);
router.get('/payments/manual', requireAuth, requireAdmin, listManualPayments);
router.post('/payments/manual', requireAuth, requireAdmin, recordManualPayment);
router.post('/payments/:id/cancel', requireAuth, requireAdmin, cancelManualPayment);
router.get('/normalize', requireAuth, requireAdmin, listVariants);
router.post('/normalize', requireAuth, requireAdmin, mergeVariants);
router.get('/backup.xlsx', requireAuth, requireAdmin, downloadBackup);
router.get('/storage-check', requireAuth, requireAdmin, storageCheck);
router.get('/tickets', requireAuth, requireAdmin, listTicketsAdmin);
router.get('/tickets/:id', requireAuth, requireAdmin, getTicketAdmin);
router.post('/tickets/:id/reply', requireAuth, requireAdmin, replyTicketAdmin);
router.patch('/tickets/:id', requireAuth, requireAdmin, setTicketStatus);
router.get('/flagged', requireAuth, requireAdmin, getFlaggedData);
router.get('/business-units/breakdown', requireAuth, requireAdmin, getBusinessUnitBreakdown);
router.get('/export/payments', requireAuth, requireAdmin, exportPaymentsCsv);
router.get('/owners', requireAuth, requireAdmin, listOwnersAdmin);
router.post('/owners', requireAuth, requireAdmin, createOwnerAdmin);
router.post('/owners/:id/units', requireAuth, requireAdmin, createUnitAdmin);
router.post('/owners/bulk-reset', requireAuth, requireAdmin, bulkResetPasswords);
router.post('/owners/:id/reset-password', requireAuth, requireAdmin, resetOwnerPassword);
router.patch('/owners/:id', requireAuth, requireAdmin, updateOwnerAdmin);
router.patch('/business-units/:id', requireAuth, requireAdmin, updateBusinessUnitAdmin);

router.get('/periods', requireAuth, requireAdmin, listPeriods);
router.get('/report/xlsx', requireAuth, requireAdmin, downloadReport);
router.post('/report/preview', requireAuth, requireAdmin, uploadReportFile, previewImport);
router.post('/report/apply', requireAuth, requireAdmin, uploadReportFile, applyImport);
router.get('/history', requireAuth, requireAdmin, listHistory);

router.get('/test-data', requireAuth, requireAdmin, listTestData);
router.post('/test-data/delete', requireAuth, requireAdmin, deleteTestData);

export default router;
