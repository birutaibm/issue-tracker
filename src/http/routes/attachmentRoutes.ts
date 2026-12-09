import { Router } from 'express';
import multer from 'multer';
import {
  upload as uploadAttachment,
  list as listAttachments,
  serve as serveAttachment,
  remove as removeAttachment,
} from '../controllers/attachmentController.js';

const upload = multer({ storage: multer.memoryStorage() });

const router = Router({ mergeParams: true });

router.post('/', upload.single('file'), uploadAttachment);
router.get('/', listAttachments);
router.get('/:attachmentId', serveAttachment);
router.delete('/:attachmentId', removeAttachment);

export default router;
