import express from 'express';
import { authenticate, authorize } from '../middlewares/auth.js';
import { upload } from '../middlewares/upload.js';
import { getMarket, updateMarket, createStall, updateStall, deleteStall, rateStall, removeStallRating } from '../controllers/christmasMarket.controller.js';

const router = express.Router();
router.use(authenticate);
router.get('/', getMarket);
router.put('/stalls/:id/rating', rateStall);
router.delete('/stalls/:id/rating', removeStallRating);
router.put('/', authorize('super_admin'), updateMarket);
const stallImages = upload.fields([{ name: 'images', maxCount: 5 }, { name: 'marker_image', maxCount: 1 }]);
router.post('/stalls', authorize('super_admin'), stallImages, createStall);
router.put('/stalls/:id', authorize('super_admin'), stallImages, updateStall);
router.delete('/stalls/:id', authorize('super_admin'), deleteStall);
export default router;
