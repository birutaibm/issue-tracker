import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import { useCardsStore } from '@/stores/cards';
import api from '@/api/client';
import type { Attachment, CardLinks, CardWithContent } from '@shared/types';

const mockGet = vi.mocked(api.get);
const mockPost = vi.mocked(api.post);
const mockDelete = vi.mocked(api.delete);

const baseAttachment: Attachment = {
  id: 1,
  card_id: 1,
  filename: 'notes.txt',
  original_filename: 'notes.txt',
  mime_type: 'text/plain',
  size: 123,
  created_at: '2026-12-16T10:00:00Z',
  download_url: '/api/cards/1/attachments/1',
  content: 'hello world',
};

beforeEach(() => {
  setActivePinia(createPinia());
  vi.clearAllMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('cards store - attachments', () => {
  describe('fetchAttachments', () => {
    it('should set attachments from API response', async () => {
      mockGet.mockResolvedValueOnce({ data: [baseAttachment] });

      const store = useCardsStore();
      const result = await store.fetchAttachments(1);

      expect(mockGet).toHaveBeenCalledWith('/cards/1/attachments');
      expect(store.attachments).toEqual([baseAttachment]);
      expect(store.error).toBeNull();
      expect(result).toEqual([baseAttachment]);
    });

    it('should set error when API fails', async () => {
      mockGet.mockRejectedValueOnce(new Error('Network error'));

      const store = useCardsStore();
      await expect(store.fetchAttachments(1)).rejects.toThrow('Network error');

      expect(store.attachments).toEqual([]);
      expect(store.error).toBe('Failed to load attachments');
    });
  });

  describe('uploadAttachment', () => {
    it('should upload file and add attachment to list', async () => {
      const file = new File(['content'], 'file.txt', { type: 'text/plain' });
      mockPost.mockResolvedValueOnce({ data: baseAttachment });

      const store = useCardsStore();
      const result = await store.uploadAttachment(1, file);

      expect(mockPost).toHaveBeenCalledWith('/cards/1/attachments', expect.any(FormData), {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      expect(store.attachments).toContainEqual(baseAttachment);
      expect(result).toEqual(baseAttachment);
      expect(store.error).toBeNull();
    });

    it('should set error when upload fails', async () => {
      const file = new File(['content'], 'file.txt', { type: 'text/plain' });
      mockPost.mockRejectedValueOnce(new Error('Upload failed'));

      const store = useCardsStore();
      await expect(store.uploadAttachment(1, file)).rejects.toThrow('Upload failed');

      expect(store.attachments).toEqual([]);
      expect(store.error).toBe('Failed to upload attachment');
    });
  });

  describe('deleteAttachment', () => {
    it('should remove attachment from list after deletion', async () => {
      const store = useCardsStore();
      store.attachments = [baseAttachment, { ...baseAttachment, id: 2 }];
      mockDelete.mockResolvedValueOnce(undefined);

      await store.deleteAttachment(1, 1);

      expect(mockDelete).toHaveBeenCalledWith('/cards/1/attachments/1');
      expect(store.attachments).toHaveLength(1);
      expect(store.attachments[0].id).toBe(2);
      expect(store.error).toBeNull();
    });

    it('should set error when delete fails', async () => {
      const store = useCardsStore();
      store.attachments = [baseAttachment];
      mockDelete.mockRejectedValueOnce(new Error('Delete failed'));

      await expect(store.deleteAttachment(1, 1)).rejects.toThrow('Delete failed');

      expect(store.attachments).toHaveLength(1);
      expect(store.error).toBe('Failed to delete attachment');
    });
  });

  describe('clearCurrentCard', () => {
    it('should clear attachments', () => {
      const store = useCardsStore();
      store.attachments = [baseAttachment];
      store.currentCard = {
        id: 1,
        title: 'Card',
        status: 'todo',
        project_id: 1,
        path: '',
        content: '',
        created_at: '',
        updated_at: '',
        comments: [],
      } as CardWithContent;

      store.clearCurrentCard();

      expect(store.attachments).toEqual([]);
      expect(store.currentCard).toBeNull();
    });
  });
});

const emptyLinks: CardLinks = {
  parent: null,
  children: [],
  blocks: [],
  blocked_by: [],
  related: [],
};

const mockCurrentCard = (): CardWithContent => ({
  id: 1,
  title: 'Card',
  status: 'todo',
  project_id: 1,
  path: 'projects/test/cards/card.md',
  content: '',
  created_at: '',
  updated_at: '',
  comments: [],
  links: emptyLinks,
});

describe('cards store - links', () => {
  describe('addLink', () => {
    it('should post the link and update currentCard links', async () => {
      const links: CardLinks = {
        ...emptyLinks,
        related: [{ link_id: 1, card: { id: 2, title: 'Other Card', status: 'todo' } }],
      };
      mockPost.mockResolvedValueOnce({ data: links });

      const store = useCardsStore();
      store.currentCard = mockCurrentCard();

      const result = await store.addLink(1, 'related', 2);

      expect(mockPost).toHaveBeenCalledWith('/cards/1/links', {
        type: 'related',
        target_card_id: 2,
      });
      expect(store.currentCard?.links).toEqual(links);
      expect(result).toEqual(links);
      expect(store.error).toBeNull();
    });

    it('should not update currentCard when linking another card', async () => {
      mockPost.mockResolvedValueOnce({ data: emptyLinks });

      const store = useCardsStore();
      store.currentCard = mockCurrentCard();

      await store.addLink(2, 'blocks', 3);

      expect(store.currentCard?.links).toEqual(emptyLinks);
    });

    it('should surface the backend error message on failure', async () => {
      mockPost.mockRejectedValueOnce({
        isAxiosError: true,
        response: { data: { error: 'This link would create a cycle of blocked cards' } },
      });

      const store = useCardsStore();
      store.currentCard = mockCurrentCard();

      // O axios rejeita com um objeto de erro, não com um Error
      await store.addLink(1, 'blocks', 2).catch(() => undefined);

      expect(store.error).toBe('This link would create a cycle of blocked cards');
    });

    it('should fall back to a generic message when the error has no payload', async () => {
      mockPost.mockRejectedValueOnce(new Error('Network error'));

      const store = useCardsStore();

      await expect(store.addLink(1, 'related', 2)).rejects.toThrow('Network error');

      expect(store.error).toBe('Failed to add link');
    });
  });

  describe('removeLink', () => {
    it('should delete the link and refetch the grouped links', async () => {
      mockDelete.mockResolvedValueOnce(undefined);
      mockGet.mockResolvedValueOnce({ data: emptyLinks });

      const store = useCardsStore();
      store.currentCard = {
        ...mockCurrentCard(),
        links: {
          ...emptyLinks,
          blocks: [{ link_id: 3, card: { id: 2, title: 'Blocked', status: 'todo' } }],
        },
      };

      await store.removeLink(1, 3);

      expect(mockDelete).toHaveBeenCalledWith('/cards/1/links/3');
      expect(mockGet).toHaveBeenCalledWith('/cards/1/links');
      expect(store.currentCard?.links).toEqual(emptyLinks);
      expect(store.error).toBeNull();
    });

    it('should surface the backend error message on failure', async () => {
      mockDelete.mockRejectedValueOnce({
        isAxiosError: true,
        response: { data: { error: 'Card link not found' } },
      });

      const store = useCardsStore();

      // O axios rejeita com um objeto de erro, não com um Error
      await store.removeLink(1, 99).catch(() => undefined);

      expect(store.error).toBe('Card link not found');
    });
  });
});
