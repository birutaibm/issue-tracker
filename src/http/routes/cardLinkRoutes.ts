import { Router } from 'express';
import { list, create, remove } from '../controllers/cardLinkController.js';

const router = Router({ mergeParams: true });

router.get('/', list);
router.post('/', create);
router.delete('/:linkId', remove);

export default router;
