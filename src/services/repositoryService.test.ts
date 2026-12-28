import { describe, it, expect, beforeEach, afterAll, beforeAll } from '@jest/globals';
import {
  addRepository,
  listProjectRepositories,
  getRepository,
  updateProjectRepository,
  removeRepository,
  findProjectByRepository,
  getProjectRepositories,
  normalizeRemoteUrl,
  RepositoryError,
} from '../services/repositoryService.js';
import { createProject, deleteProject } from '../services/projectService.js';
import { createCard } from '../services/cardService.js';
import {
  TEST_BASE_DIR,
  setupTestEnvironment,
  teardownTestEnvironment,
  createTestProjectWithBoard,
} from '../__tests__/test-utils.js';
import {
  setupTestDatabase,
  teardownTestDatabase,
  truncateTestTables,
} from '../__tests__/test-db.js';
import { rm } from 'fs/promises';
import { ensureBaseDir } from '../services/FileSystem.js';

describe('Repository Service', () => {
  beforeAll(async () => {
    await setupTestEnvironment();
    await setupTestDatabase();
  });

  beforeEach(async () => {
    await truncateTestTables();
    await rm(TEST_BASE_DIR, { recursive: true, force: true }).catch(() => {});
    await ensureBaseDir();
  });

  afterAll(async () => {
    await teardownTestDatabase();
    await teardownTestEnvironment();
  });

  describe('addRepository', () => {
    it('should associate a repository with a project', async () => {
      const project = await createProject('Test Project');
      const repository = await addRepository(
        project.id,
        'git@github.com:acme/web.git',
        'Frontend repository'
      );

      expect(repository.project_id).toBe(project.id);
      expect(repository.remote_url).toBe('git@github.com:acme/web.git');
      expect(repository.description).toBe('Frontend repository');
    });

    it('should throw when the project does not exist', async () => {
      await expect(addRepository(999, 'git@github.com:acme/web.git', 'Frontend')).rejects.toThrow(
        RepositoryError
      );
      await expect(addRepository(999, 'git@github.com:acme/web.git', 'Frontend')).rejects.toThrow(
        /Project with id 999 not found/
      );
    });

    it('should throw when remote_url is missing', async () => {
      const project = await createProject('Test Project');
      await expect(addRepository(project.id, '', 'Frontend')).rejects.toThrow(/remote_url/);
      await expect(addRepository(project.id, '   ', 'Frontend')).rejects.toThrow(/remote_url/);
    });

    it('should throw when description is missing', async () => {
      const project = await createProject('Test Project');
      await expect(addRepository(project.id, 'git@github.com:acme/web.git', '')).rejects.toThrow(
        /description/
      );
    });

    it('should trim remote_url and description', async () => {
      const project = await createProject('Test Project');
      const repository = await addRepository(
        project.id,
        '  git@github.com:acme/web.git  ',
        '  Frontend  '
      );
      expect(repository.remote_url).toBe('git@github.com:acme/web.git');
      expect(repository.description).toBe('Frontend');
    });

    it('should reject a remote url already used by another project', async () => {
      const first = await createProject('First');
      const second = await createProject('Second');
      await addRepository(first.id, 'git@github.com:acme/web.git', 'Frontend');

      let error: RepositoryError | undefined;
      try {
        await addRepository(second.id, 'git@github.com:acme/web.git', 'Frontend again');
      } catch (err) {
        error = err as RepositoryError;
      }
      expect(error).toBeDefined();
      expect(error?.status).toBe(409);
      expect(error?.message).toContain('already associated with project');
    });

    it('should reject the same remote url twice in the same project', async () => {
      const project = await createProject('Test Project');
      await addRepository(project.id, 'git@github.com:acme/web.git', 'Frontend');

      let error: RepositoryError | undefined;
      try {
        await addRepository(project.id, 'git@github.com:acme/web.git', 'Duplicate');
      } catch (err) {
        error = err as RepositoryError;
      }
      expect(error).toBeDefined();
      expect(error?.status).toBe(409);
      expect(error?.message).toContain('already associated with this project');
    });

    it('should allow a project to have multiple repositories', async () => {
      const project = await createProject('Test Project');
      await addRepository(project.id, 'git@github.com:acme/web.git', 'Frontend');
      await addRepository(project.id, 'git@github.com:acme/api.git', 'Backend');

      const repositories = await listProjectRepositories(project.id);
      expect(repositories).toHaveLength(2);
    });
  });

  describe('listProjectRepositories', () => {
    it('should list repositories of a project', async () => {
      const project = await createProject('Test Project');
      await addRepository(project.id, 'git@github.com:acme/web.git', 'Frontend');
      await addRepository(project.id, 'git@github.com:acme/api.git', 'Backend');

      const repositories = await listProjectRepositories(project.id);
      expect(repositories.map((r) => r.remote_url).sort()).toEqual([
        'git@github.com:acme/api.git',
        'git@github.com:acme/web.git',
      ]);
    });

    it('should throw when project does not exist', async () => {
      await expect(listProjectRepositories(999)).rejects.toThrow(/Project with id 999 not found/);
    });

    it('should list every repository when project id is omitted', async () => {
      const project = await createProject('Test Project');
      await addRepository(project.id, 'git@github.com:acme/web.git', 'Frontend');

      const repositories = await listProjectRepositories();
      expect(repositories.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('getProjectRepositories', () => {
    it('should throw when project does not exist', async () => {
      await expect(getProjectRepositories(999)).rejects.toThrow(/Project with id 999 not found/);
    });
  });

  describe('updateProjectRepository', () => {
    it('should update description', async () => {
      const project = await createProject('Test Project');
      const repository = await addRepository(project.id, 'git@github.com:acme/web.git', 'Frontend');

      const updated = await updateProjectRepository(repository.id, { description: 'Web frontend' });
      expect(updated?.description).toBe('Web frontend');
      expect(updated?.remote_url).toBe('git@github.com:acme/web.git');
    });

    it('should update remote url', async () => {
      const project = await createProject('Test Project');
      const repository = await addRepository(project.id, 'git@github.com:acme/web.git', 'Frontend');

      const updated = await updateProjectRepository(repository.id, {
        remote_url: 'git@github.com:acme/webapp.git',
      });
      expect(updated?.remote_url).toBe('git@github.com:acme/webapp.git');
    });

    it('should throw when repository does not exist', async () => {
      await expect(updateProjectRepository(999, { description: 'x' })).rejects.toThrow(
        /Repository with id 999 not found/
      );
    });

    it('should reject renaming to a remote url used elsewhere', async () => {
      const project = await createProject('Test Project');
      const other = await createProject('Other');
      const repository = await addRepository(project.id, 'git@github.com:acme/web.git', 'Frontend');
      await addRepository(other.id, 'git@github.com:acme/api.git', 'Backend');

      let error: RepositoryError | undefined;
      try {
        await updateProjectRepository(repository.id, { remote_url: 'git@github.com:acme/api.git' });
      } catch (err) {
        error = err as RepositoryError;
      }
      expect(error).toBeDefined();
      expect(error?.status).toBe(409);
    });

    it('should keep its own remote url when renaming to the same value', async () => {
      const project = await createProject('Test Project');
      const repository = await addRepository(project.id, 'git@github.com:acme/web.git', 'Frontend');

      const updated = await updateProjectRepository(repository.id, {
        remote_url: 'git@github.com:acme/web.git',
      });
      expect(updated?.remote_url).toBe('git@github.com:acme/web.git');
    });

    it('should throw on empty fields', async () => {
      const project = await createProject('Test Project');
      const repository = await addRepository(project.id, 'git@github.com:acme/web.git', 'Frontend');

      await expect(updateProjectRepository(repository.id, { description: '' })).rejects.toThrow(
        /description/
      );
      await expect(updateProjectRepository(repository.id, { remote_url: '' })).rejects.toThrow(
        /remote_url/
      );
    });

    it('should return the repository unchanged when nothing to update', async () => {
      const project = await createProject('Test Project');
      const repository = await addRepository(project.id, 'git@github.com:acme/web.git', 'Frontend');

      const updated = await updateProjectRepository(repository.id, {});
      expect(updated?.description).toBe('Frontend');
    });
  });

  describe('removeRepository', () => {
    it('should remove a repository', async () => {
      const project = await createProject('Test Project');
      const repository = await addRepository(project.id, 'git@github.com:acme/web.git', 'Frontend');

      const removed = await removeRepository(repository.id);
      expect(removed).toBe(true);
      expect(await getRepository(repository.id)).toBeNull();
    });

    it('should throw when repository does not exist', async () => {
      await expect(removeRepository(999)).rejects.toThrow(/Repository with id 999 not found/);
    });
  });

  describe('findProjectByRepository', () => {
    it('should find the project that gathers the cards of a repository', async () => {
      const { project, board } = await createTestProjectWithBoard('Test Project');
      await createCard(project.id, board.id, 'Card 1', 'Description 1');
      await addRepository(project.id, 'git@github.com:acme/web.git', 'Frontend');

      const found = await findProjectByRepository('git@github.com:acme/web.git');
      expect(found).not.toBeNull();
      expect(found?.id).toBe(project.id);
      expect(found?.title).toBe('Test Project');
      expect(found?.cards.map((c) => c.title)).toEqual(['Card 1']);
    });

    it('should return null when no project is associated with the remote url', async () => {
      const found = await findProjectByRepository('git@github.com:acme/unknown.git');
      expect(found).toBeNull();
    });

    it('should throw on empty remote url', async () => {
      await expect(findProjectByRepository('')).rejects.toThrow(/remote_url/);
    });

    it('should trim the remote url before looking up', async () => {
      const project = await createProject('Test Project');
      await addRepository(project.id, 'git@github.com:acme/web.git', 'Frontend');

      const found = await findProjectByRepository('  git@github.com:acme/web.git  ');
      expect(found?.id).toBe(project.id);
    });
  });

  describe('remote url normalization', () => {
    it('should find the project when the remote url is in another equivalent form', async () => {
      const project = await createProject('Normalize Project');
      await addRepository(project.id, 'git@github.com:acme/web.git', 'Frontend');

      const viaHttps = await findProjectByRepository('https://github.com/acme/web.git');
      expect(viaHttps?.id).toBe(project.id);

      const viaSshProtocol = await findProjectByRepository('ssh://git@github.com/acme/web.git');
      expect(viaSshProtocol?.id).toBe(project.id);

      const withDotGit = await findProjectByRepository('git@github.com:acme/web');
      expect(withDotGit?.id).toBe(project.id);
    });

    it('should reject registering the same repository in another url form', async () => {
      const project = await createProject('Normalize Duplicate Project');
      await addRepository(project.id, 'git@github.com:acme/web.git', 'Frontend');

      await expect(
        addRepository(project.id, 'https://github.com/acme/web.git', 'Duplicated form')
      ).rejects.toThrow(/already associated/);
    });

    it('should allow renaming a repository to the equivalent https form of itself', async () => {
      const project = await createProject('Normalize Rename Project');
      const repository = await addRepository(project.id, 'git@github.com:acme/web.git', 'Frontend');

      const updated = await updateProjectRepository(repository.id, {
        remote_url: 'https://github.com/acme/web.git',
      });
      expect(updated?.remote_url).toBe('https://github.com/acme/web.git');

      const found = await findProjectByRepository('git@github.com:acme/web.git');
      expect(found?.id).toBe(project.id);
    });

    it('should reject renaming to another repository equivalent form', async () => {
      const project = await createProject('Normalize Conflict Project');
      const other = await createProject('Normalize Other Project');
      await addRepository(other.id, 'git@github.com:acme/api.git', 'Backend');
      const repository = await addRepository(project.id, 'git@github.com:acme/web.git', 'Frontend');

      await expect(
        updateProjectRepository(repository.id, { remote_url: 'https://github.com/acme/api.git' })
      ).rejects.toThrow(/already associated/);
    });
  });

  describe('normalizeRemoteUrl', () => {
    it('should return null for empty input', () => {
      expect(normalizeRemoteUrl('')).toBeNull();
      expect(normalizeRemoteUrl('   ')).toBeNull();
    });

    it('should equate ssh scp-like, ssh://, git:// and https forms of the same remote', () => {
      const forms = [
        'git@github.com:acme/web.git',
        'ssh://git@github.com/acme/web.git',
        'ssh://git@github.com:22/acme/web.git',
        'git://github.com/acme/web.git',
        'https://github.com/acme/web.git',
        'https://github.com/acme/web',
        'HTTPS://GitHub.com/acme/web.git/',
      ];
      const normalized = forms.map((f) => normalizeRemoteUrl(f));
      expect(new Set(normalized).size).toBe(1);
      expect(normalized[0]).toBe('https://github.com/acme/web');
    });

    it('should keep non-remote strings unchanged', () => {
      expect(normalizeRemoteUrl('just-a-string')).toBe('just-a-string');
    });
  });

  describe('project deletion', () => {
    it('should remove the repositories when the project is deleted', async () => {
      const project = await createProject('Test Project');
      await addRepository(project.id, 'git@github.com:acme/web.git', 'Frontend');
      await addRepository(project.id, 'git@github.com:acme/api.git', 'Backend');

      await deleteProject(project.id);
      const knex = (await import('../db/client.js')).getKnex();
      const remaining = await knex('repositories').where({ project_id: project.id });
      expect(remaining).toHaveLength(0);
    });
  });
});
