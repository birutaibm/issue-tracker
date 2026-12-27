import { Router } from 'express';
import { list, create, update, remove } from '../controllers/repositoryController.js';

// Rotas escopadas ao projeto: /projects/:projectId/repositories
const projectRouter = Router({ mergeParams: true });

projectRouter.get('/', list);
projectRouter.post('/', create);

// Rotas por id do repositório: /repositories/:id
const itemRouter = Router();

itemRouter.patch('/:id', update);
itemRouter.delete('/:id', remove);

export { itemRouter };
export default projectRouter;
