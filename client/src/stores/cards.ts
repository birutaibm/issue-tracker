import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { isAxiosError } from 'axios';
import api from '@/api/client';
import type {
  Card,
  CardWithContent,
  CardLinks,
  CreateCardInput,
  LinkType,
  UpdateCardInput,
  Attachment,
} from '@shared/types';

// Extrai a mensagem de erro do backend quando disponível (ex.: ciclo de bloqueio)
function getApiErrorMessage(err: unknown, fallback: string): string {
  if (isAxiosError(err)) {
    const data = err.response?.data as { error?: string } | undefined;
    if (data?.error) return data.error;
  }
  return fallback;
}

export const useCardsStore = defineStore('cards', () => {
  const cards = ref<Card[]>([]);
  const currentCard = ref<CardWithContent | null>(null);
  const loading = ref(false);
  const error = ref<string | null>(null);
  const attachments = ref<Attachment[]>([]);

  async function fetchCards(projectId: number) {
    loading.value = true;
    error.value = null;
    try {
      const response = await api.get<Card[]>(`/projects/${projectId}/cards`);
      cards.value = response.data;
    } catch (err) {
      error.value = 'Failed to load cards';
      console.error(err);
    } finally {
      loading.value = false;
    }
  }

  async function fetchCard(id: number) {
    loading.value = true;
    error.value = null;
    try {
      const response = await api.get<CardWithContent>(`/cards/${id}`);
      currentCard.value = response.data;
    } catch (err) {
      error.value = 'Failed to load card';
      console.error(err);
    } finally {
      loading.value = false;
    }
  }

  async function createCard(projectId: number, input: CreateCardInput) {
    loading.value = true;
    error.value = null;
    try {
      const response = await api.post<Card>(`/projects/${projectId}/cards`, input);
      cards.value.push(response.data);
      return response.data;
    } catch (err) {
      error.value = 'Failed to create card';
      console.error(err);
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function createProvisionalCard(projectId: number): Promise<Card> {
    loading.value = true;
    error.value = null;
    try {
      const response = await api.post<Card>(`/projects/${projectId}/cards`, {
        title: null,
        description: '',
        status: 'creating',
      });
      cards.value.push(response.data);
      return response.data;
    } catch (err) {
      error.value = 'Failed to create provisional card';
      console.error(err);
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function updateCard(id: number, input: UpdateCardInput) {
    loading.value = true;
    error.value = null;
    try {
      const response = await api.patch<Card>(`/cards/${id}`, input);
      const index = cards.value.findIndex((c) => c.id === id);
      if (index !== -1) {
        cards.value[index] = response.data;
      }
      if (currentCard.value?.id === id) {
        currentCard.value = { ...currentCard.value, ...response.data };
      }
      return response.data;
    } catch (err) {
      error.value = 'Failed to update card';
      console.error(err);
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function deleteCard(id: number) {
    loading.value = true;
    error.value = null;
    try {
      await api.delete(`/cards/${id}`);
      cards.value = cards.value.filter((c) => c.id !== id);
      if (currentCard.value?.id === id) {
        currentCard.value = null;
      }
    } catch (err) {
      error.value = 'Failed to delete card';
      console.error(err);
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function deleteComment(cardId: number, commentId: number) {
    error.value = null;
    try {
      await api.delete(`/cards/${cardId}/comments/${commentId}`);
      if (currentCard.value?.id === cardId) {
        currentCard.value.comments = currentCard.value.comments.filter((c) => c.id !== commentId);
      }
    } catch (err) {
      error.value = 'Failed to delete comment';
      console.error(err);
      throw err;
    }
  }

  async function fetchAttachments(cardId: number) {
    error.value = null;
    try {
      const response = await api.get<Attachment[]>(`/cards/${cardId}/attachments`);
      attachments.value = response.data;
      return response.data;
    } catch (err) {
      error.value = 'Failed to load attachments';
      console.error(err);
      throw err;
    }
  }

  async function uploadAttachment(cardId: number, file: File) {
    error.value = null;
    try {
      const formData = new FormData();
      formData.append('file', file);
      const response = await api.post<Attachment>(`/cards/${cardId}/attachments`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      attachments.value.push(response.data);
      return response.data;
    } catch (err) {
      error.value = 'Failed to upload attachment';
      console.error(err);
      throw err;
    }
  }

  async function deleteAttachment(cardId: number, attachmentId: number) {
    error.value = null;
    try {
      await api.delete(`/cards/${cardId}/attachments/${attachmentId}`);
      attachments.value = attachments.value.filter((a) => a.id !== attachmentId);
    } catch (err) {
      error.value = 'Failed to delete attachment';
      console.error(err);
      throw err;
    }
  }

  async function addLink(cardId: number, type: LinkType, targetCardId: number) {
    error.value = null;
    try {
      const response = await api.post<CardLinks>(`/cards/${cardId}/links`, {
        type,
        target_card_id: targetCardId,
      });
      if (currentCard.value?.id === cardId) {
        currentCard.value = { ...currentCard.value, links: response.data };
      }
      return response.data;
    } catch (err) {
      error.value = getApiErrorMessage(err, 'Failed to add link');
      console.error(err);
      throw err;
    }
  }

  async function removeLink(cardId: number, linkId: number) {
    error.value = null;
    try {
      await api.delete(`/cards/${cardId}/links/${linkId}`);
      if (currentCard.value?.id === cardId) {
        const response = await api.get<CardLinks>(`/cards/${cardId}/links`);
        currentCard.value = { ...currentCard.value, links: response.data };
      }
    } catch (err) {
      error.value = getApiErrorMessage(err, 'Failed to remove link');
      console.error(err);
      throw err;
    }
  }

  function clearCurrentCard() {
    currentCard.value = null;
    attachments.value = [];
  }

  const cardsByStatus = computed(() => {
    const todo = cards.value.filter((c) => c.status === 'todo');
    const inProgress = cards.value.filter((c) => c.status === 'in_progress');
    const done = cards.value.filter((c) => c.status === 'done');
    return { todo, in_progress: inProgress, done };
  });

  return {
    cards,
    currentCard,
    attachments,
    loading,
    error,
    cardsByStatus,
    fetchCards,
    fetchCard,
    createCard,
    createProvisionalCard,
    updateCard,
    deleteCard,
    deleteComment,
    fetchAttachments,
    uploadAttachment,
    deleteAttachment,
    addLink,
    removeLink,
    clearCurrentCard,
  };
});
