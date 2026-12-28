import { Router } from 'express';
import projectRoutes from './routes/projectRoutes.js';
import cardRoutes from './routes/cardRoutes.js';
import commentRoutes from './routes/commentRoutes.js';
import attachmentRoutes from './routes/attachmentRoutes.js';
import cardLinkRoutes from './routes/cardLinkRoutes.js';
import repositoryRoutes, { itemRouter as repositoryItemRoutes } from './routes/repositoryRoutes.js';
import boardRoutes, { projectBoardsRouter } from './routes/boardRoutes.js';
import assetRoutes from './routes/assetRoutes.js';
import {
  getById as getCardById,
  update as updateCard,
  remove as deleteCard,
} from './controllers/cardController.js';

const router = Router();

router.use('/projects', projectRoutes);
router.use('/projects/:projectId/cards', cardRoutes);
router.use('/projects/:projectId/repositories', repositoryRoutes);
router.use('/projects/:projectId/boards', projectBoardsRouter);
router.use('/repositories', repositoryItemRoutes);
router.use('/boards', boardRoutes);
router.use('/cards/:cardId/comments', commentRoutes);
router.use('/cards/:cardId/attachments', attachmentRoutes);
router.use('/cards/:cardId/links', cardLinkRoutes);

// Direct card access by ID (for card detail view)
router.get('/cards/:id', getCardById);
router.patch('/cards/:id', updateCard);
router.delete('/cards/:id', deleteCard);

router.use('/', assetRoutes);

export default router;
