import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mount, RouterLinkStub, flushPromises } from '@vue/test-utils';
import { setActivePinia, createPinia } from 'pinia';
import CardLinks from './CardLinks.vue';
import { useCardsStore } from '@/stores/cards';
import api from '@/api/client';
import type { Card, CardLinks as CardLinksType } from '@shared/types';

const mockGet = vi.mocked(api.get);
const mockPost = vi.mocked(api.post);
const mockDelete = vi.mocked(api.delete);

const emptyLinks: CardLinksType = {
  parent: null,
  children: [],
  blocks: [],
  blocked_by: [],
  related: [],
};

const projectCard = (id: number, title: string, status: Card['status'] = 'todo'): Card => ({
  id,
  title,
  status,
  project_id: 1,
  board_id: 1,
  path: `projects/test/cards/card-${id}.md`,
  content: '',
  created_at: '2026-12-25T10:00:00Z',
  updated_at: '2026-12-25T10:00:00Z',
});

beforeEach(() => {
  setActivePinia(createPinia());
  vi.clearAllMocks();
  // Evita que o fetchCards do onMounted falhe com resposta indefinida
  mockGet.mockResolvedValue({ data: [] });
});

afterEach(() => {
  vi.restoreAllMocks();
});

function renderComponent(
  props: {
    cardId?: number;
    projectId?: number;
    links?: CardLinksType;
    editable?: boolean;
  } = {}
) {
  return mount(CardLinks, {
    props: {
      cardId: 1,
      projectId: 1,
      links: emptyLinks,
      ...props,
    },
    global: {
      stubs: { RouterLink: RouterLinkStub },
    },
  });
}

describe('CardLinks', () => {
  describe('rendering', () => {
    it('should not render when empty and not editable', () => {
      const wrapper = renderComponent({ editable: false });
      expect(wrapper.find('.card-links').exists()).toBe(false);
    });

    it('should render when there are links', () => {
      const links: CardLinksType = {
        ...emptyLinks,
        children: [{ link_id: 1, card: { id: 2, title: 'Sub card', status: 'todo' } }],
      };
      const wrapper = renderComponent({ links, editable: false });
      expect(wrapper.find('.card-links').exists()).toBe(true);
      expect(wrapper.text()).toContain('Subcards');
      expect(wrapper.text()).toContain('Sub card');
    });

    it('should render the add form when editable', () => {
      const wrapper = renderComponent({ editable: true });
      expect(wrapper.find('.add-link').exists()).toBe(true);
      expect(wrapper.text()).toContain('Nenhum relacionamento ainda.');
    });

    it('should show the total count of links', () => {
      const links: CardLinksType = {
        ...emptyLinks,
        parent: { link_id: 1, card: { id: 2, title: 'Pai', status: 'done' } },
        children: [{ link_id: 2, card: { id: 3, title: 'Filho', status: 'todo' } }],
        related: [{ link_id: 3, card: { id: 4, title: 'Irmão', status: 'in_progress' } }],
      };
      const wrapper = renderComponent({ links, editable: false });
      expect(wrapper.find('.links-count').text()).toBe('3');
    });

    it('should link each entry to the card detail route', () => {
      const links: CardLinksType = {
        ...emptyLinks,
        blocks: [{ link_id: 5, card: { id: 2, title: 'Blocked card', status: 'todo' } }],
      };
      const wrapper = renderComponent({ links, editable: false });
      const link = wrapper.findComponent(RouterLinkStub);
      expect(link.props('to')).toBe('/projects/1/cards/2');
    });
  });

  describe('add form', () => {
    it('should exclude the current card and creating cards from the picker', async () => {
      const store = useCardsStore();
      store.cards = [
        projectCard(1, 'Self'),
        projectCard(2, 'Other'),
        projectCard(3, 'Draft', 'creating'),
      ];

      const wrapper = renderComponent({ editable: true });
      const options = wrapper.findAll('.link-card-select option');
      const optionValues = options.map((o) => o.attributes('value'));
      expect(optionValues).toContain('2');
      expect(optionValues).not.toContain('1');
      expect(optionValues).not.toContain('3');
      expect(wrapper.text()).toContain('Other');
      expect(wrapper.text()).not.toContain('Draft');
    });

    it('should create a link via the form', async () => {
      const store = useCardsStore();
      store.cards = [projectCard(2, 'Other Card')];

      mockPost.mockResolvedValueOnce({
        data: {
          ...emptyLinks,
          related: [{ link_id: 1, card: { id: 2, title: 'Other Card', status: 'todo' } }],
        },
      });

      const wrapper = renderComponent({ editable: true });
      await wrapper.find('.link-select').setValue('related');
      await wrapper.find('.link-card-select').setValue('2');
      await wrapper.find('button.btn-primary').trigger('click');
      await flushPromises();

      expect(mockPost).toHaveBeenCalledWith('/cards/1/links', {
        type: 'related',
        target_card_id: 2,
      });
    });

    it('should show the backend error message when the link fails', async () => {
      const store = useCardsStore();
      store.cards = [projectCard(2, 'Other Card')];

      mockPost.mockRejectedValueOnce({
        isAxiosError: true,
        response: { data: { error: 'Cards must belong to the same project to be linked' } },
      });

      const wrapper = renderComponent({ editable: true });
      await wrapper.find('.link-card-select').setValue('2');
      await wrapper.find('button.btn-primary').trigger('click');
      await flushPromises();

      expect(wrapper.find('.link-error').text()).toBe(
        'Cards must belong to the same project to be linked'
      );
    });
  });

  describe('remove link', () => {
    it('should delete the link when the remove button is clicked', async () => {
      const store = useCardsStore();
      // Popula os cards para o onMounted não consumir o mock de refetch de links
      store.cards = [projectCard(2, 'Blocked card')];

      mockDelete.mockResolvedValueOnce(undefined);
      mockGet.mockResolvedValueOnce({ data: emptyLinks });

      const links: CardLinksType = {
        ...emptyLinks,
        blocks: [{ link_id: 7, card: { id: 2, title: 'Blocked card', status: 'todo' } }],
      };
      const wrapper = renderComponent({ links, editable: true });

      await wrapper.find('.link-remove').trigger('click');
      await flushPromises();

      expect(mockDelete).toHaveBeenCalledWith('/cards/1/links/7');
    });

    it('should not show remove buttons when not editable', () => {
      const links: CardLinksType = {
        ...emptyLinks,
        blocks: [{ link_id: 7, card: { id: 2, title: 'Blocked card', status: 'todo' } }],
      };
      const wrapper = renderComponent({ links, editable: false });
      expect(wrapper.find('.link-remove').exists()).toBe(false);
    });
  });
});
