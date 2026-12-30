import { defineStore } from 'pinia';
import { ref } from 'vue';
import api from '@/api/client';
import type { BoardWithDefinition, CreateBoardInput, UpdateBoardInput } from '@shared/types';

export const useBoardsStore = defineStore('boards', () => {
  const boards = ref<BoardWithDefinition[]>([]);
  const projectBoards = ref<BoardWithDefinition[]>([]);
  const loading = ref(false);
  const error = ref<string | null>(null);

  async function fetchBoards() {
    loading.value = true;
    error.value = null;
    try {
      const response = await api.get<BoardWithDefinition[]>('/boards');
      boards.value = response.data;
    } catch (err) {
      error.value = 'Failed to load boards';
      console.error(err);
    } finally {
      loading.value = false;
    }
  }

  async function fetchProjectBoards(projectId: number) {
    loading.value = true;
    error.value = null;
    try {
      const response = await api.get<BoardWithDefinition[]>(`/projects/${projectId}/boards`);
      projectBoards.value = response.data;
    } catch (err) {
      error.value = 'Failed to load project boards';
      console.error(err);
    } finally {
      loading.value = false;
    }
  }

  async function createBoard(input: CreateBoardInput) {
    loading.value = true;
    error.value = null;
    try {
      const response = await api.post<BoardWithDefinition>('/boards', input);
      boards.value.push(response.data);
      return response.data;
    } catch (err) {
      error.value = getApiErrorMessage(err, 'Failed to create board');
      console.error(err);
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function updateBoard(id: number, input: UpdateBoardInput) {
    loading.value = true;
    error.value = null;
    try {
      const response = await api.patch<BoardWithDefinition>(`/boards/${id}`, input);
      const index = boards.value.findIndex((b) => b.id === id);
      if (index !== -1) {
        boards.value[index] = response.data;
      }
      const projectIndex = projectBoards.value.findIndex((b) => b.id === id);
      if (projectIndex !== -1) {
        projectBoards.value[projectIndex] = response.data;
      }
      return response.data;
    } catch (err) {
      error.value = getApiErrorMessage(err, 'Failed to update board');
      console.error(err);
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function deleteBoard(id: number) {
    error.value = null;
    try {
      await api.delete(`/boards/${id}`);
      boards.value = boards.value.filter((b) => b.id !== id);
      projectBoards.value = projectBoards.value.filter((b) => b.id !== id);
    } catch (err) {
      error.value = getApiErrorMessage(err, 'Failed to delete board');
      console.error(err);
      throw err;
    }
  }

  async function associateBoard(projectId: number, boardId: number) {
    error.value = null;
    try {
      const response = await api.post<BoardWithDefinition>(`/projects/${projectId}/boards`, {
        board_id: boardId,
      });
      projectBoards.value.push(response.data);
    } catch (err) {
      error.value = getApiErrorMessage(err, 'Failed to associate board');
      console.error(err);
      throw err;
    }
  }

  async function dissociateBoard(projectId: number, boardId: number) {
    error.value = null;
    try {
      await api.delete(`/projects/${projectId}/boards/${boardId}`);
      projectBoards.value = projectBoards.value.filter((b) => b.id !== boardId);
    } catch (err) {
      error.value = getApiErrorMessage(err, 'Failed to remove board from project');
      console.error(err);
      throw err;
    }
  }

  function clearProjectBoards() {
    projectBoards.value = [];
  }

  return {
    boards,
    projectBoards,
    loading,
    error,
    fetchBoards,
    fetchProjectBoards,
    createBoard,
    updateBoard,
    deleteBoard,
    associateBoard,
    dissociateBoard,
    clearProjectBoards,
  };
});

// Extrai a mensagem de erro do backend quando disponível (ex.: status em uso)
function getApiErrorMessage(err: unknown, fallback: string): string {
  const axiosErr = err as { response?: { data?: { error?: string } } };
  if (axiosErr?.response?.data?.error) {
    return axiosErr.response.data.error;
  }
  return fallback;
}
