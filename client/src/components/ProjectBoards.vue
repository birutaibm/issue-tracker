<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useBoardsStore } from '@/stores/boards';
import type { BoardWithDefinition } from '@shared/types';

interface Props {
  projectId: number;
}

const props = defineProps<Props>();

const boardsStore = useBoardsStore();

const selectedBoardId = ref<number | ''>('');
const adding = ref(false);
const sectionError = ref<string | null>(null);

const associatedBoardIds = computed(() => new Set(boardsStore.projectBoards.map((b) => b.id)));

const associateOptions = computed(() =>
  boardsStore.boards.filter((board) => !associatedBoardIds.value.has(board.id))
);

async function load() {
  sectionError.value = null;
  // Limpa a seleção ANTES dos fetches: resetar depois disputaria com o
  // usuário selecionando uma opção assim que ela aparece.
  selectedBoardId.value = '';
  await Promise.all([
    boardsStore.fetchProjectBoards(props.projectId).catch(() => {}),
    boardsStore.fetchBoards().catch(() => {}),
  ]);
}

onMounted(() => {
  load();
});

watch(
  () => props.projectId,
  () => {
    load();
  }
);

async function handleAssociate() {
  if (selectedBoardId.value === '' || selectedBoardId.value === null) {
    sectionError.value = 'Select a board to associate';
    return;
  }
  sectionError.value = null;
  adding.value = true;
  try {
    await boardsStore.associateBoard(props.projectId, Number(selectedBoardId.value));
    selectedBoardId.value = '';
  } catch {
    sectionError.value = boardsStore.error ?? 'Failed to associate board';
  } finally {
    adding.value = false;
  }
}

async function handleDissociate(board: BoardWithDefinition) {
  const confirmed = window.confirm(
    `Remove board "${board.title}" from this project? Cards of this project on this board must be deleted first.`
  );
  if (!confirmed) return;
  sectionError.value = null;
  try {
    await boardsStore.dissociateBoard(props.projectId, board.id);
  } catch {
    sectionError.value = boardsStore.error ?? 'Failed to remove board from project';
  }
}
</script>

<template>
  <div class="project-boards-section">
    <div class="section-header">
      <h3>Boards</h3>
      <router-link to="/boards" class="manage-link">Manage boards</router-link>
    </div>

    <div v-if="boardsStore.loading" class="loading">Loading boards...</div>

    <ul v-else-if="boardsStore.projectBoards.length > 0" class="board-list">
      <li v-for="board in boardsStore.projectBoards" :key="board.id" class="board-item">
        <div class="board-info">
          <span class="board-title">{{ board.title }}</span>
          <div class="board-statuses">
            <span
              v-for="status in board.statuses"
              :key="status.id"
              class="status-chip"
              :style="{ backgroundColor: status.color, color: '#fff' }"
            >
              {{ status.label }}
            </span>
          </div>
        </div>
        <button class="btn btn-danger btn-small" @click="handleDissociate(board)">Remove</button>
      </li>
    </ul>

    <p v-else class="empty-state">
      No boards associated with this project. Associate a board to create cards.
    </p>

    <div class="add-board">
      <select v-model="selectedBoardId" class="board-select" :disabled="adding">
        <option value="" disabled>Select a board…</option>
        <option v-for="board in associateOptions" :key="board.id" :value="board.id">
          {{ board.title }}
        </option>
      </select>
      <button
        class="btn btn-primary btn-small"
        @click="handleAssociate"
        :disabled="adding || associateOptions.length === 0"
      >
        {{ adding ? 'Adding...' : 'Add board' }}
      </button>
    </div>
    <p v-if="associateOptions.length === 0 && boardsStore.projectBoards.length > 0" class="hint">
      All existing boards are already associated with this project.
    </p>
    <p v-if="sectionError" class="error">{{ sectionError }}</p>
  </div>
</template>

<style scoped>
.project-boards-section {
  margin-top: 1.5rem;
  padding: 1rem;
  background: white;
  border-radius: 8px;
  border: 1px solid #e0e0e0;
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
}

.section-header h3 {
  margin: 0 0 1rem 0;
}

.manage-link {
  font-size: 0.8125rem;
  color: #42b883;
  text-decoration: none;
}

.manage-link:hover {
  text-decoration: underline;
}

.board-list {
  list-style: none;
  padding: 0;
  margin: 0 0 1rem 0;
}

.board-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  padding: 0.5rem 0;
  border-bottom: 1px solid #eee;
}

.board-item:last-child {
  border-bottom: none;
}

.board-info {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  overflow: hidden;
}

.board-title {
  font-weight: 500;
  font-size: 0.9375rem;
}

.board-statuses {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
}

.status-chip {
  font-size: 0.7rem;
  font-weight: 500;
  padding: 0.1rem 0.45rem;
  border-radius: 999px;
  white-space: nowrap;
}

.add-board {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
  align-items: center;
}

.board-select {
  flex: 1;
  min-width: 200px;
  padding: 0.4rem 0.5rem;
  border: 1px solid #ddd;
  border-radius: 4px;
  background: white;
}

.hint {
  color: #999;
  font-size: 0.8125rem;
  margin: 0.5rem 0 0 0;
}

.empty-state {
  color: #999;
  font-size: 0.875rem;
  margin-bottom: 1rem;
}

.error {
  color: #d32f2f;
  font-size: 0.875rem;
  margin: 0.5rem 0 0 0;
}

.loading {
  color: #999;
  font-size: 0.875rem;
  margin-bottom: 1rem;
}

.btn-small {
  padding: 0.25rem 0.75rem;
  font-size: 0.875rem;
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

.btn-primary {
  background: #42b883;
  color: white;
}

.btn-primary:hover:not(:disabled) {
  background: #36a070;
}

.btn-danger {
  background: #d32f2f;
  color: white;
}

.btn-danger:hover {
  background: #b71c1c;
}

.btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
</style>
