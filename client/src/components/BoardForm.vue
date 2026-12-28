<script setup lang="ts">
import { ref, computed } from 'vue';
import { useBoardsStore } from '@/stores/boards';
import type { BoardWithDefinition } from '@shared/types';

interface Props {
  board?: BoardWithDefinition;
}

interface Emits {
  close: [];
  saved: [];
}

const props = defineProps<Props>();
const emit = defineEmits<Emits>();

const boardsStore = useBoardsStore();

interface StatusDraft {
  id?: number;
  slug: string;
  label: string;
  color: string;
  slugEdited: boolean;
}

const COLOR_PALETTE = [
  '#ff9800',
  '#2196f3',
  '#4caf50',
  '#9c27b0',
  '#e91e63',
  '#009688',
  '#795548',
  '#607d8b',
];

const isEditing = computed(() => !!props.board);
const title = ref(props.board?.title ?? '');
const error = ref<string | null>(null);
const loading = ref(false);

/** Transições como pares de índices dos statuses do rascunho ([from, to]). */
const transitionPairs = ref<[number, number][]>([]);

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function defaultStatuses(): StatusDraft[] {
  const rows = [
    { slug: 'todo', label: 'Todo', color: '#ff9800' },
    { slug: 'in_progress', label: 'In Progress', color: '#2196f3' },
    { slug: 'done', label: 'Done', color: '#4caf50' },
  ];
  return rows.map((row) => ({ ...row, slugEdited: true }));
}

const statuses = ref<StatusDraft[]>([]);

function initDraft() {
  if (props.board) {
    statuses.value = props.board.statuses.map((status) => ({
      id: status.id,
      slug: status.slug,
      label: status.label,
      color: status.color,
      slugEdited: true,
    }));
    const slugById = new Map(props.board.statuses.map((s) => [s.id, s.slug]));
    transitionPairs.value = props.board.transitions
      .map((transition) => {
        const fromSlug = slugById.get(transition.from_status_id);
        const toSlug = slugById.get(transition.to_status_id);
        if (!fromSlug || !toSlug) return null;
        const from = statuses.value.findIndex((s) => s.slug === fromSlug);
        const to = statuses.value.findIndex((s) => s.slug === toSlug);
        if (from === -1 || to === -1) return null;
        return [from, to] as [number, number];
      })
      .filter((pair): pair is [number, number] => pair !== null);
  } else {
    statuses.value = defaultStatuses();
    // Transições livres entre os statuses default (comportamento clássico)
    transitionPairs.value = [];
    for (let i = 0; i < statuses.value.length; i++) {
      for (let j = 0; j < statuses.value.length; j++) {
        if (i !== j) transitionPairs.value.push([i, j]);
      }
    }
  }
}
initDraft();

function addStatus() {
  statuses.value.push({
    slug: `status-${statuses.value.length + 1}`,
    label: 'New Status',
    color: COLOR_PALETTE[statuses.value.length % COLOR_PALETTE.length],
    slugEdited: false,
  });
}

function removeStatus(index: number) {
  transitionPairs.value = transitionPairs.value
    .filter(([from, to]) => from !== index && to !== index)
    .map(
      ([from, to]) => [from > index ? from - 1 : from, to > index ? to - 1 : to] as [number, number]
    );
  statuses.value.splice(index, 1);
}

function moveStatus(index: number, direction: -1 | 1) {
  const target = index + direction;
  if (target < 0 || target >= statuses.value.length) return;

  const remap = (idx: number) => {
    if (idx === index) return target;
    if (idx === target) return index;
    return idx;
  };
  transitionPairs.value = transitionPairs.value.map(
    ([from, to]) => [remap(from), remap(to)] as [number, number]
  );

  const [moved] = statuses.value.splice(index, 1);
  statuses.value.splice(target, 0, moved);
}

function updateLabel(index: number, label: string) {
  const status = statuses.value[index];
  status.label = label;
  if (!status.slugEdited) {
    status.slug = slugify(label);
  }
}

function markSlugEdited(index: number) {
  statuses.value[index].slugEdited = true;
}

function updateSlug(index: number, slug: string) {
  statuses.value[index].slug = slugify(slug);
  statuses.value[index].slugEdited = true;
}

function hasTransition(from: number, to: number): boolean {
  return transitionPairs.value.some(([f, t]) => f === from && t === to);
}

function toggleTransition(from: number, to: number) {
  if (from === to) return;
  if (hasTransition(from, to)) {
    transitionPairs.value = transitionPairs.value.filter(([f, t]) => !(f === from && t === to));
  } else {
    transitionPairs.value.push([from, to]);
  }
}

const isTransitionValid = (from: number, to: number) => {
  const pair = transitionPairs.value.find(([f, t]) => f === from && t === to);
  return pair !== undefined;
};

async function handleSubmit() {
  if (!title.value.trim()) {
    error.value = 'Title is required';
    return;
  }
  if (statuses.value.length === 0) {
    error.value = 'A board requires at least one status';
    return;
  }

  const slugs = statuses.value.map((s) => s.slug);
  if (new Set(slugs).size !== slugs.length) {
    error.value = 'Status slugs must be unique';
    return;
  }
  if (slugs.some((slug) => !slug || slug === 'creating')) {
    error.value = "Every status needs a slug ('creating' is reserved)";
    return;
  }

  const payload = {
    title: title.value.trim(),
    statuses: statuses.value.map((status, index) => ({
      id: status.id,
      slug: status.slug,
      label: status.label.trim() || status.slug,
      color: status.color,
      position: index,
    })),
    transitions: transitionPairs.value.map(([from, to]) => ({
      from_slug: statuses.value[from].slug,
      to_slug: statuses.value[to].slug,
    })),
  };

  loading.value = true;
  error.value = null;
  try {
    if (isEditing.value && props.board) {
      await boardsStore.updateBoard(props.board.id, payload);
    } else {
      await boardsStore.createBoard(payload);
    }
    emit('saved');
  } catch {
    error.value = boardsStore.error ?? 'Failed to save board';
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div class="modal-overlay" @click="emit('close')">
    <div class="modal modal-large" @click.stop>
      <div class="modal-header">
        <h3>{{ isEditing ? 'Edit Board' : 'New Board' }}</h3>
        <button class="modal-close" @click="emit('close')">×</button>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <label for="board-title">Title</label>
          <input
            id="board-title"
            v-model="title"
            type="text"
            placeholder="Board title (e.g. Kanban, Bugs, Roadmap)"
            :disabled="loading"
          />
        </div>

        <div class="form-group">
          <label>Statuses <span class="hint">(first = initial status of new cards)</span></label>
          <div class="status-rows">
            <div v-for="(status, index) in statuses" :key="index" class="status-row">
              <div class="status-order">
                <button
                  class="btn-tiny"
                  :disabled="index === 0"
                  title="Move up"
                  @click="moveStatus(index, -1)"
                >
                  ↑
                </button>
                <button
                  class="btn-tiny"
                  :disabled="index === statuses.length - 1"
                  title="Move down"
                  @click="moveStatus(index, 1)"
                >
                  ↓
                </button>
              </div>
              <select v-model="status.color" class="status-color" :title="`Color: ${status.color}`">
                <option
                  v-for="color in COLOR_PALETTE"
                  :key="color"
                  :value="color"
                  :style="{ backgroundColor: color }"
                >
                  ●
                </option>
              </select>
              <input
                :value="status.label"
                type="text"
                class="status-label"
                placeholder="Label"
                :disabled="loading"
                @input="updateLabel(index, ($event.target as HTMLInputElement).value)"
              />
              <input
                :value="status.slug"
                type="text"
                class="status-slug"
                placeholder="slug"
                :disabled="loading"
                @input="updateSlug(index, ($event.target as HTMLInputElement).value)"
                @change="markSlugEdited(index)"
              />
              <button
                class="btn-tiny btn-remove"
                title="Remove status"
                :disabled="loading"
                @click="removeStatus(index)"
              >
                ×
              </button>
            </div>
          </div>
          <button class="btn btn-secondary btn-small" type="button" @click="addStatus">
            + Add status
          </button>
        </div>

        <div class="form-group" v-if="statuses.length > 0">
          <label>Allowed transitions</label>
          <p class="hint transitions-hint">
            Check the status changes that cards on this board may perform (rows → columns).
          </p>
          <div class="transitions-matrix-wrap">
            <table class="transitions-matrix">
              <thead>
                <tr>
                  <th></th>
                  <th v-for="(status, index) in statuses" :key="`h-${index}`">
                    <span
                      class="matrix-chip"
                      :style="{ backgroundColor: status.color, color: '#fff' }"
                    >
                      {{ status.label }}
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(status, rowIndex) in statuses" :key="`r-${rowIndex}`">
                  <th>
                    <span
                      class="matrix-chip"
                      :style="{ backgroundColor: status.color, color: '#fff' }"
                    >
                      {{ status.label }}
                    </span>
                  </th>
                  <td v-for="(_, colIndex) in statuses" :key="`c-${rowIndex}-${colIndex}`">
                    <input
                      v-if="rowIndex !== colIndex"
                      type="checkbox"
                      :checked="isTransitionValid(rowIndex, colIndex)"
                      :disabled="loading"
                      @change="toggleTransition(rowIndex, colIndex)"
                    />
                    <span v-else class="matrix-self">—</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <p v-if="error" class="error">{{ error }}</p>
      </div>
      <div class="modal-footer">
        <button class="btn btn-secondary" @click="emit('close')" :disabled="loading">Cancel</button>
        <button class="btn btn-primary" @click="handleSubmit" :disabled="loading">
          {{ loading ? 'Saving...' : isEditing ? 'Save' : 'Create' }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 1rem;
  overflow-y: auto;
}

.modal {
  background: white;
  border-radius: 8px;
  padding: 1.5rem;
  width: 100%;
  max-width: 600px;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.15);
}

.modal-large {
  max-width: 860px;
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
}

.modal-header h3 {
  margin: 0;
}

.modal-close {
  background: none;
  border: none;
  font-size: 1.5rem;
  cursor: pointer;
  color: #999;
  line-height: 1;
}

.modal-close:hover {
  color: #333;
}

.form-group {
  margin-bottom: 1.25rem;
}

.form-group > label {
  display: block;
  margin-bottom: 0.5rem;
  font-weight: 500;
}

.hint {
  font-weight: 400;
  font-size: 0.8125rem;
  color: #888;
}

.form-group input[type='text'] {
  width: 100%;
  padding: 0.5rem;
  border: 1px solid #ddd;
  border-radius: 4px;
  font-size: 1rem;
  box-sizing: border-box;
  font-family: inherit;
}

.form-group input[type='text']:focus {
  outline: none;
  border-color: #42b883;
  box-shadow: 0 0 0 2px rgba(66, 184, 131, 0.2);
}

.status-rows {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-bottom: 0.75rem;
}

.status-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.status-order {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
}

.btn-tiny {
  padding: 0 0.4rem;
  border: 1px solid #ddd;
  background: #fafafa;
  border-radius: 4px;
  cursor: pointer;
  font-size: 0.75rem;
  line-height: 1.2;
}

.btn-tiny:disabled {
  opacity: 0.35;
  cursor: default;
}

.btn-remove {
  color: #d32f2f;
  font-size: 1rem;
}

.status-color {
  border: 1px solid #ddd;
  border-radius: 4px;
  width: 2.6rem;
  padding: 0.25rem;
  font-size: 1rem;
  cursor: pointer;
}

.status-label {
  flex: 1;
  min-width: 120px;
}

.status-slug {
  width: 130px;
  font-family: monospace;
  font-size: 0.8125rem;
  color: #666;
}

.transitions-hint {
  margin: 0 0 0.75rem 0;
}

.transitions-matrix-wrap {
  overflow-x: auto;
}

.transitions-matrix {
  border-collapse: collapse;
}

.transitions-matrix th,
.transitions-matrix td {
  padding: 0.3rem 0.45rem;
  text-align: center;
}

.matrix-chip {
  display: inline-block;
  padding: 0.2rem 0.55rem;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 500;
  white-space: nowrap;
}

.matrix-self {
  color: #ccc;
}

.transitions-matrix input[type='checkbox'] {
  width: 1.05rem;
  height: 1.05rem;
  cursor: pointer;
  accent-color: #42b883;
}

.error {
  color: #d32f2f;
  font-size: 0.875rem;
  margin: 0.5rem 0 0 0;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  margin-top: 1.5rem;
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

.btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.btn-primary {
  background: #42b883;
  color: white;
}

.btn-primary:hover:not(:disabled) {
  background: #36a070;
}

.btn-secondary {
  background: #e0e0e0;
  color: #333;
}

.btn-secondary:hover:not(:disabled) {
  background: #d0d0d0;
}

.btn-small {
  padding: 0.25rem 0.75rem;
  font-size: 0.8125rem;
}
</style>
