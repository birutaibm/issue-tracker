import { defineStore } from 'pinia';
import { ref } from 'vue';
import api from '@/api/client';
import type {
  Repository,
  CreateRepositoryInput,
  UpdateRepositoryInput,
  ProjectWithCards,
} from '@shared/types';

export const useRepositoriesStore = defineStore('repositories', () => {
  const repositories = ref<Repository[]>([]);
  const loading = ref(false);
  const error = ref<string | null>(null);

  async function fetchRepositories(projectId: number) {
    loading.value = true;
    error.value = null;
    try {
      const response = await api.get<Repository[]>(`/projects/${projectId}/repositories`);
      repositories.value = response.data;
    } catch (err) {
      error.value = 'Failed to load repositories';
      console.error(err);
    } finally {
      loading.value = false;
    }
  }

  async function createRepository(projectId: number, input: CreateRepositoryInput) {
    loading.value = true;
    error.value = null;
    try {
      const response = await api.post<Repository>(`/projects/${projectId}/repositories`, input);
      repositories.value.push(response.data);
      return response.data;
    } catch (err) {
      error.value = 'Failed to add repository';
      console.error(err);
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function updateRepository(id: number, input: UpdateRepositoryInput) {
    loading.value = true;
    error.value = null;
    try {
      const response = await api.patch<Repository>(`/repositories/${id}`, input);
      const index = repositories.value.findIndex((r) => r.id === id);
      if (index !== -1) {
        repositories.value[index] = response.data;
      }
      return response.data;
    } catch (err) {
      error.value = 'Failed to update repository';
      console.error(err);
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function removeRepository(id: number) {
    loading.value = true;
    error.value = null;
    try {
      await api.delete(`/repositories/${id}`);
      repositories.value = repositories.value.filter((r) => r.id !== id);
    } catch (err) {
      error.value = 'Failed to remove repository';
      console.error(err);
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function findProjectByRepository(remoteUrl: string): Promise<ProjectWithCards | null> {
    loading.value = true;
    error.value = null;
    try {
      const response = await api.get<ProjectWithCards>('/projects/by-repository', {
        params: { remote_url: remoteUrl },
      });
      return response.data;
    } catch (err) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      error.value =
        status === 404
          ? 'No project found for this repository remote url'
          : 'Failed to look up project by repository';
      console.error(err);
      return null;
    } finally {
      loading.value = false;
    }
  }

  return {
    repositories,
    loading,
    error,
    fetchRepositories,
    createRepository,
    updateRepository,
    removeRepository,
    findProjectByRepository,
  };
});
