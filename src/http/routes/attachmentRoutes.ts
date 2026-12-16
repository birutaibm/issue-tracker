import { Router } from 'express';
import multer from 'multer';
import { upload, list, serve, remove } from '../controllers/attachmentController.js';

const router = Router({ mergeParams: true });

// Armazena o arquivo em memória (Buffer) para o service gravar no filesystem
const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  // No file size limit (per card decision: "Tamanho de arquivo: ilimitado")
});

router.post('/', uploadMiddleware.single('file'), upload);
router.get('/', list);
router.get('/:attachmentId', serve);
router.delete('/:attachmentId', remove);

export default router;
