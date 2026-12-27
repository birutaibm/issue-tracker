import { asyncHandler } from '../middleware/asyncHandler.js';
import {
  addRepository,
  getProjectRepositories,
  updateProjectRepository,
  removeRepository,
  findProjectByRepository,
  RepositoryError,
} from '../../services/repositoryService.js';
import { getProjectById } from '../../services/projectService.js';

export const list = asyncHandler(async (req, res) => {
  const projectId = Number(req.params.projectId);

  const project = await getProjectById(projectId);
  if (!project) {
    return res.status(404).json({ error: 'Project not found' });
  }

  const repositories = await getProjectRepositories(projectId);
  return res.json(repositories);
});

export const create = asyncHandler(async (req, res) => {
  const projectId = Number(req.params.projectId);
  const { remote_url: remoteUrl, description } = req.body ?? {};

  if (remoteUrl === undefined || description === undefined) {
    return res.status(400).json({ error: 'remote_url and description are required' });
  }

  try {
    const repository = await addRepository(projectId, remoteUrl, description);
    return res.status(201).json(repository);
  } catch (err) {
    if (err instanceof RepositoryError) {
      return res.status(err.status).json({ error: err.message });
    }
    throw err;
  }
});

export const update = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const { remote_url: remoteUrl, description } = req.body ?? {};

  if (remoteUrl === undefined && description === undefined) {
    return res.status(400).json({ error: 'remote_url or description is required' });
  }

  const input: { remote_url?: string; description?: string } = {};
  if (remoteUrl !== undefined) input.remote_url = remoteUrl;
  if (description !== undefined) input.description = description;

  try {
    const repository = await updateProjectRepository(id, input);
    if (!repository) {
      return res.status(404).json({ error: 'Repository not found' });
    }
    return res.json(repository);
  } catch (err) {
    if (err instanceof RepositoryError) {
      return res.status(err.status).json({ error: err.message });
    }
    throw err;
  }
});

export const remove = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);

  try {
    const removed = await removeRepository(id);
    if (!removed) {
      return res.status(404).json({ error: 'Repository not found' });
    }
    return res.status(204).send();
  } catch (err) {
    if (err instanceof RepositoryError) {
      return res.status(err.status).json({ error: err.message });
    }
    throw err;
  }
});

export const findByRepository = asyncHandler(async (req, res) => {
  const remoteUrl = (req.query.remote_url as string | undefined) ?? '';

  if (!remoteUrl.trim()) {
    return res.status(400).json({ error: 'remote_url query parameter is required' });
  }

  const project = await findProjectByRepository(remoteUrl);
  if (!project) {
    return res.status(404).json({ error: `No project found for remote url ${remoteUrl}` });
  }
  return res.json(project);
});
