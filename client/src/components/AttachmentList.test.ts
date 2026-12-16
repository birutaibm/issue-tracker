import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mount } from '@vue/test-utils';
import { setActivePinia, createPinia } from 'pinia';
import AttachmentList from './AttachmentList.vue';
import { useCardsStore } from '@/stores/cards';
import type { Attachment } from '@shared/types';

const imageAttachment: Attachment = {
  id: 1,
  card_id: 1,
  filename: 'photo.png',
  original_filename: 'photo.png',
  mime_type: 'image/png',
  size: 5000,
  created_at: '2026-12-16T10:00:00Z',
  download_url: '/api/cards/1/attachments/1',
  content: null,
};

const textAttachment: Attachment = {
  id: 2,
  card_id: 1,
  filename: 'notes.txt',
  original_filename: 'notes.txt',
  mime_type: 'text/plain',
  size: 123,
  created_at: '2026-12-16T10:00:00Z',
  download_url: '/api/cards/1/attachments/2',
  content: 'hello',
};

beforeEach(() => {
  setActivePinia(createPinia());
  vi.clearAllMocks();
  // window.confirm é mockado no setup.ts, retornando true por padrão
});

afterEach(() => {
  vi.restoreAllMocks();
});

function renderComponent(props: {
  cardId?: number;
  attachments?: Attachment[];
  editable?: boolean;
}) {
  return mount(AttachmentList, {
    props: {
      cardId: 1,
      attachments: [],
      ...props,
    },
  });
}

describe('AttachmentList', () => {
  describe('rendering', () => {
    it('should not render when no attachments and not editable', () => {
      const wrapper = renderComponent({ attachments: [], editable: false });
      expect(wrapper.find('.attachment-list').exists()).toBe(false);
    });

    it('should render when there are attachments', () => {
      const wrapper = renderComponent({ attachments: [textAttachment], editable: false });
      expect(wrapper.find('.attachment-list').exists()).toBe(true);
      expect(wrapper.text()).toContain('notes.txt');
    });

    it('should render add attachment section when editable', () => {
      const wrapper = renderComponent({ attachments: [], editable: true });
      expect(wrapper.find('.add-attachment').exists()).toBe(true);
      expect(wrapper.text()).toContain('Anexar arquivo');
    });

    it('should not render add attachment section when not editable', () => {
      const wrapper = renderComponent({ attachments: [], editable: false });
      expect(wrapper.find('.add-attachment').exists()).toBe(false);
    });

    it('should display attachment count', () => {
      const wrapper = renderComponent({
        attachments: [textAttachment, imageAttachment],
        editable: false,
      });
      expect(wrapper.find('.attachment-count').text()).toContain('2');
    });
  });

  describe('icons by mime type', () => {
    it('should show image icon for images', () => {
      const wrapper = renderComponent({ attachments: [imageAttachment], editable: false });
      expect(wrapper.find('.attachment-icon').text()).toContain('🖼️');
    });

    it('should show text icon for text/plain', () => {
      const wrapper = renderComponent({ attachments: [textAttachment], editable: false });
      expect(wrapper.find('.attachment-icon').text()).toContain('📃');
    });

    it('should show pdf icon for application/pdf', () => {
      const pdf: Attachment = {
        ...textAttachment,
        mime_type: 'application/pdf',
        original_filename: 'doc.pdf',
      };
      const wrapper = renderComponent({ attachments: [pdf], editable: false });
      expect(wrapper.find('.attachment-icon').text()).toContain('📄');
    });

    it('should show generic attachment icon for unknown mime', () => {
      const unknown: Attachment = {
        ...textAttachment,
        mime_type: 'application/octet-stream',
        original_filename: 'file.bin',
      };
      const wrapper = renderComponent({ attachments: [unknown], editable: false });
      expect(wrapper.find('.attachment-icon').text()).toContain('📎');
    });
  });

  describe('thumbnail vs download link', () => {
    it('should render clickable thumbnail for images', () => {
      const wrapper = renderComponent({ attachments: [imageAttachment], editable: false });
      const link = wrapper.find('.image-thumbnail-link');
      expect(link.exists()).toBe(true);
      expect(link.attributes('href')).toBe('/api/cards/1/attachments/1');
      expect(link.attributes('target')).toBe('_blank');
      expect(link.attributes('rel')).toBe('noopener noreferrer');
      expect(link.find('img').exists()).toBe(true);
    });

    it('should render "Baixar" button for non-images', () => {
      const wrapper = renderComponent({ attachments: [textAttachment], editable: false });
      const downloadLink = wrapper.find('.btn-outline');
      expect(downloadLink.exists()).toBe(true);
      expect(downloadLink.text()).toContain('Baixar');
      expect(downloadLink.attributes('href')).toBe('/api/cards/1/attachments/2');
      expect(downloadLink.attributes('target')).toBe('_blank');
      expect(downloadLink.attributes('rel')).toBe('noopener noreferrer');
    });

    it('should not render thumbnail link for non-images', () => {
      const wrapper = renderComponent({ attachments: [textAttachment], editable: false });
      expect(wrapper.find('.image-thumbnail-link').exists()).toBe(false);
    });

    it('should not render "Baixar" button for images', () => {
      const wrapper = renderComponent({ attachments: [imageAttachment], editable: false });
      expect(wrapper.find('.btn-outline').exists()).toBe(false);
    });
  });

  describe('delete attachment', () => {
    it('should show delete button when editable', () => {
      const wrapper = renderComponent({ attachments: [textAttachment], editable: true });
      const deleteBtn = wrapper.find('.btn-danger');
      expect(deleteBtn.exists()).toBe(true);
      expect(deleteBtn.text()).toContain('Excluir');
    });

    it('should not show delete button when not editable', () => {
      const wrapper = renderComponent({ attachments: [textAttachment], editable: false });
      expect(wrapper.find('.btn-danger').exists()).toBe(false);
    });

    it('should call deleteAttachment on store when delete confirmed', async () => {
      const store = useCardsStore();
      const deleteSpy = vi.spyOn(store, 'deleteAttachment');
      const confirmSpy = vi.fn(() => true);
      vi.mocked(window.confirm).mockImplementation(confirmSpy);

      const wrapper = renderComponent({ attachments: [textAttachment], editable: true });
      await wrapper.find('.btn-danger').trigger('click');

      expect(confirmSpy).toHaveBeenCalledWith(
        'Delete attachment "notes.txt"? This cannot be undone.'
      );
      expect(deleteSpy).toHaveBeenCalledWith(1, 2);
    });

    it('should not call deleteAttachment when cancel is clicked', async () => {
      const store = useCardsStore();
      const deleteSpy = vi.spyOn(store, 'deleteAttachment');
      const confirmSpy = vi.fn(() => false);
      vi.mocked(window.confirm).mockImplementation(confirmSpy);

      const wrapper = renderComponent({ attachments: [textAttachment], editable: true });
      await wrapper.find('.btn-danger').trigger('click');

      expect(deleteSpy).not.toHaveBeenCalled();
    });
  });

  describe('upload attachment', () => {
    it('should call uploadAttachment on file selection', async () => {
      const store = useCardsStore();
      const uploadSpy = vi.spyOn(store, 'uploadAttachment').mockResolvedValue(textAttachment);

      const wrapper = renderComponent({ attachments: [], editable: true });
      const input = wrapper.find('input[type="file"]');
      const file = new File(['content'], 'file.txt', { type: 'text/plain' });

      Object.defineProperty(input.element, 'files', { value: [file] });
      await input.trigger('change');

      expect(uploadSpy).toHaveBeenCalledWith(1, file);
    });

    it('should show uploading state while uploading', async () => {
      const store = useCardsStore();
      let resolveUpload: (val: Attachment) => void;
      const uploadPromise = new Promise<Attachment>((res) => {
        resolveUpload = res;
      });
      vi.spyOn(store, 'uploadAttachment').mockReturnValue(uploadPromise);

      const wrapper = renderComponent({ attachments: [], editable: true });
      const input = wrapper.find('input[type="file"]');
      const file = new File(['content'], 'file.txt', { type: 'text/plain' });

      Object.defineProperty(input.element, 'files', { value: [file] });
      await input.trigger('change');

      expect(wrapper.find('.uploading').exists()).toBe(true);
      expect(wrapper.text()).toContain('Enviando arquivo...');

      resolveUpload(textAttachment);
      await uploadPromise;

      await vi.waitFor(() => {
        expect(wrapper.find('.uploading').exists()).toBe(false);
      });
    });
  });

  describe('metadata', () => {
    it('should display formatted size and date', () => {
      const large: Attachment = { ...textAttachment, size: 1234 };
      const wrapper = renderComponent({ attachments: [large], editable: false });
      const meta = wrapper.find('.attachment-meta').text();
      expect(meta).toContain('1.21 KB');
      expect(meta).toContain('16/12/2026');
    });

    it('should display bytes for small files', () => {
      const wrapper = renderComponent({ attachments: [textAttachment], editable: false });
      const meta = wrapper.find('.attachment-meta').text();
      expect(meta).toContain('123 B');
      expect(meta).toContain('16/12/2026');
    });

    it('should display original filename', () => {
      const wrapper = renderComponent({ attachments: [textAttachment], editable: false });
      expect(wrapper.find('.attachment-name').text()).toBe('notes.txt');
    });

    it('should display saved filename', () => {
      const wrapper = renderComponent({ attachments: [textAttachment], editable: false });
      expect(wrapper.find('.attachment-saved-name').text()).toBe('./notes.txt');
    });
  });
});
