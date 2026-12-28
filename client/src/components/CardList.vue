<script setup lang="ts">
import { computed } from 'vue';
import type { BoardStatus } from '@shared/types';

interface Props {
  cards: {
    id: number;
    title: string;
    status: string;
  }[];
  loading: boolean;
  /** Statuses do board ao qual os cards pertencem (label + cor). */
  statuses?: BoardStatus[];
}

interface Emits {
  'card-click': [number];
}

const props = defineProps<Props>();
const emit = defineEmits<Emits>();

const statusBySlug = computed(() => {
  const map = new Map<string, BoardStatus>();
  for (const status of props.statuses ?? []) {
    map.set(status.slug, status);
  }
  return map;
});

const DEFAULT_COLOR = '#607d8b';

function getStatusLabel(status: string) {
  return statusBySlug.value.get(status)?.label ?? status;
}

function getStatusColor(status: string) {
  return statusBySlug.value.get(status)?.color ?? DEFAULT_COLOR;
}
</script>

<template>
  <div class="card-list">
    <div v-if="loading" class="loading">Loading cards...</div>
    <div v-else-if="props.cards.length === 0" class="empty-state">
      No cards on this board yet. Create the first one!
    </div>
    <div v-else class="cards-grid">
      <div
        v-for="card in props.cards"
        :key="card.id"
        class="card-item"
        :style="{ borderLeftColor: getStatusColor(card.status) }"
        @click="emit('card-click', card.id)"
      >
        <div class="card-title">{{ card.title }}</div>
        <div class="card-status" :style="{ color: getStatusColor(card.status) }">
          {{ getStatusLabel(card.status) }}
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.loading,
.empty-state {
  text-align: center;
  padding: 2rem;
  color: #666;
}

.cards-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 1rem;
}

.card-item {
  background: white;
  border-radius: 8px;
  padding: 1.25rem;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.05);
  border: 1px solid #e0e0e0;
  border-left: 4px solid #607d8b;
  cursor: pointer;
  transition:
    transform 0.2s,
    box-shadow 0.2s;
}

.card-item:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.card-title {
  font-weight: 600;
  color: #333;
  margin-bottom: 0.5rem;
}

.card-status {
  font-size: 0.875rem;
  font-weight: 500;
}
</style>
