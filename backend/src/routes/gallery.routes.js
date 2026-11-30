import { Router } from 'express';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import {
  listGalleryPosts,
  listGalleryPostsAdmin,
  getGalleryPost,
  createGalleryPost,
  setGalleryVisibility,
} from '../controllers/gallery.controller.js';

const router = Router();
router.get('/', listGalleryPosts);
router.get('/admin/all', requireAuth, requireAdmin, listGalleryPostsAdmin); // sebelum '/:id'
router.get('/:id', getGalleryPost);
router.post('/', requireAuth, requireAdmin, createGalleryPost);
router.patch('/:id/visibility', requireAuth, requireAdmin, setGalleryVisibility);

export default router;
