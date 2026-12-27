import { Router } from 'express';
import { list, create, getById, update, remove } from '../controllers/projectController.js';
import { findByRepository } from '../controllers/repositoryController.js';

const router = Router();

router.get('/', list);
router.post('/', create);
// Lookup de projeto pela url do remote de um repositório: deve vir antes de /:id.
router.get('/by-repository', findByRepository);
router.get('/:id', getById);
router.patch('/:id', update);
router.delete('/:id', remove);

export default router;
