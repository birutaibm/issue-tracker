<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { useCardsStore } from '@/stores/cards';
import type { CardLinks, LinkedCardSummary, LinkType } from '@shared/types';

interface Props {
  cardId: number;
  projectId: number;
  links: CardLinks;
  editable?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  editable: false,
});

const cardsStore = useCardsStore();

const TYPE_OPTIONS: { value: LinkType; label: string }[] = [
  { value: 'child_of', label: 'É subcard de' },
  { value: 'blocks', label: 'Bloqueia' },
  { value: 'blocked_by', label: 'É bloqueado por' },
  { value: 'related', label: 'É relacionado com' },
];

const selectedType = ref<LinkType>('related');
const selectedCardId = ref<number | null>(null);
const linking = ref(false);
const linkError = ref<string | null>(null);

onMounted(() => {
  // Garante que os cards do projeto estejam carregados para o seletor
  if (cardsStore.cards.length === 0) {
    cardsStore.fetchCards(props.projectId).catch(() => {
      // erro já registrado na store
    });
  }
});

const selectableCards = computed(() =>
  cardsStore.cards.filter((c) => c.id !== props.cardId && c.status !== 'creating')
);

const groups = computed(() => {
  const all: { label: string; entries: LinkedCardSummary[] }[] = [
    { label: 'Pai', entries: props.links.parent ? [props.links.parent] : [] },
    { label: 'Subcards', entries: props.links.children },
    { label: 'Bloqueia', entries: props.links.blocks },
    { label: 'Bloqueado por', entries: props.links.blocked_by },
    { label: 'Relacionados', entries: props.links.related },
  ];
  return all.filter((g) => g.entries.length > 0);
});

const totalCount = computed(
  () =>
    (props.links.parent ? 1 : 0) +
    props.links.children.length +
    props.links.blocks.length +
    props.links.blocked_by.length +
    props.links.related.length
);

function cardRoute(cardId: number): string {
  return `/projects/${props.projectId}/cards/${cardId}`;
}

function statusEmoji(status: string): string {
  const emojis: Record<string, string> = {
    todo: '📋',
    in_progress: '🔄',
    done: '✅',
  };
  return emojis[status] ?? '📋';
}

async function handleAddLink() {
  if (selectedCardId.value === null) return;
  linkError.value = null;
  linking.value = true;
  try {
    await cardsStore.addLink(props.cardId, selectedType.value, selectedCardId.value);
    selectedCardId.value = null;
  } catch {
    linkError.value = cardsStore.error;
  } finally {
    linking.value = false;
  }
}

async function handleRemoveLink(entry: LinkedCardSummary) {
  linkError.value = null;
  try {
    await cardsStore.removeLink(props.cardId, entry.link_id);
  } catch {
    linkError.value = cardsStore.error;
  }
}
</script>

<template>
  <div class="card-links" v-if="totalCount > 0 || props.editable">
    <h3 class="links-title">
      Relacionamentos
      <span class="links-count">{{ totalCount }}</span>
    </h3>

    <p v-if="totalCount === 0" class="no-links">Nenhum relacionamento ainda.</p>

    <div v-for="group in groups" :key="group.label" class="link-group">
      <h4 class="link-group-title">{{ group.label }}</h4>
      <ul class="link-entries">
        <li v-for="entry in group.entries" :key="entry.link_id" class="link-entry">
          <router-link :to="cardRoute(entry.card.id)" class="link-card">
            <span class="link-card-status">{{ statusEmoji(entry.card.status) }}</span>
            <span class="link-card-title">{{ entry.card.title }}</span>
          </router-link>
          <button
            v-if="props.editable"
            class="btn btn-small btn-danger link-remove"
            title="Remover relacionamento"
            @click="handleRemoveLink(entry)"
          >
            ×
          </button>
        </li>
      </ul>
    </div>

    <div v-if="props.editable" class="add-link">
      <select v-model="selectedType" class="link-select link-type-select" :disabled="linking">
        <option v-for="opt in TYPE_OPTIONS" :key="opt.value" :value="opt.value">
          {{ opt.label }}
        </option>
      </select>
      <select
        v-model.number="selectedCardId"
        class="link-select link-card-select"
        :disabled="linking"
      >
        <option :value="null" disabled>Escolha um card…</option>
        <option v-for="card in selectableCards" :key="card.id" :value="card.id">
          {{ card.title }}
        </option>
      </select>
      <button
        class="btn btn-small btn-primary"
        :disabled="linking || selectedCardId === null"
        @click="handleAddLink"
      >
        {{ linking ? 'Vinculando…' : 'Vincular' }}
      </button>
      <p v-if="selectableCards.length === 0" class="link-hint">
        Crie outros cards neste projeto para poder vinculá-los.
      </p>
      <p v-if="linkError" class="link-error">{{ linkError }}</p>
    </div>
  </div>
</template>

<style scoped>
.card-links {
  margin-top: 2rem;
  padding-top: 2rem;
  border-top: 1px solid #e0e0e0;
}

.links-title {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin: 0 0 1rem 0;
  color: #333;
  font-size: 1rem;
}

.links-count {
  font-size: 0.875rem;
  color: #999;
  font-weight: normal;
}

.no-links {
  color: #666;
  font-style: italic;
  margin: 0 0 1rem 0;
}

.link-group {
  margin-bottom: 1rem;
}

.link-group-title {
  margin: 0 0 0.5rem 0;
  font-size: 0.875rem;
  color: #666;
  font-weight: 600;
}

.link-entries {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.link-entry {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  background: #fafafa;
  border: 1px solid #e0e0e0;
  border-radius: 8px;
}

.link-card {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex: 1;
  min-width: 0;
  color: #42b883;
  text-decoration: none;
}

.link-card:hover {
  text-decoration: underline;
}

.link-card-status {
  flex-shrink: 0;
}

.link-card-title {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.link-remove {
  flex-shrink: 0;
  padding: 0 0.5rem;
  line-height: 1.25rem;
}

.add-link {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  padding: 1rem;
  border: 2px dashed #ccc;
  border-radius: 8px;
  background: #fafafa;
}

.link-select {
  padding: 0.4rem;
  border: 1px solid #ddd;
  border-radius: 4px;
  font-size: 0.875rem;
  background: white;
  max-width: 240px;
}

.link-card-select {
  flex: 1;
  min-width: 160px;
  max-width: none;
}

.link-hint {
  width: 100%;
  margin: 0;
  font-size: 0.875rem;
  color: #666;
  font-style: italic;
}

.link-error {
  width: 100%;
  margin: 0;
  font-size: 0.875rem;
  color: #d32f2f;
}

.btn {
  padding: 0.5rem 1rem;
  border-radius: 4px;
  border: none;
  cursor: pointer;
  font-size: 0.875rem;
  font-weight: 500;
  transition: background-color 0.2s;
}

.btn-small {
  padding: 0.25rem 0.5rem;
  font-size: 0.75rem;
}

.btn-primary {
  background: #42b883;
  color: white;
}

.btn-primary:hover {
  background: #36a070;
}

.btn-primary:disabled {
  background: #a5d5c2;
  cursor: not-allowed;
}

.btn-danger {
  background: #d32f2f;
  color: white;
}

.btn-danger:hover {
  background: #b71c1c;
}
</style>
