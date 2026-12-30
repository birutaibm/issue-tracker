import { Router } from 'express';
import {
  list,
  create,
  getById,
  update,
  remove,
  listForProject,
  associate,
  dissociate,
} from '../controllers/boardController.js';

// Rotas globais de boards: /boards
const boardRouter = Router();

boardRouter.get('/', list);
boardRouter.post('/', create);
boardRouter.get('/:id', getById);
boardRouter.patch('/:id', update);
boardRouter.delete('/:id', remove);

// Rotas escopadas ao projeto: /projects/:projectId/boards
const projectBoardsRouter = Router({ mergeParams: true });

projectBoardsRouter.get('/', listForProject);
projectBoardsRouter.post('/', associate);
projectBoardsRouter.delete('/:boardId', dissociate);

export { projectBoardsRouter };
export default boardRouter;
