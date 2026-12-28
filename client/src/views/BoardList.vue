<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useBoardsStore } from '@/stores/boards';
import BoardForm from '@/components/BoardForm.vue';
import type { BoardWithDefinition } from '@shared/types';

const boardsStore = useBoardsStore();
const editingBoard = ref<BoardWithDefinition | null>(null);
const showForm = ref(false);

onMounted(() => {
  boardsStore.fetchBoards();
});

function handleCreate() {
  editingBoard.value = null;
  showForm.value = true;
}

function handleEdit(board: BoardWithDefinition) {
  editingBoard.value = board;
  showForm.value = true;
}

async function handleDelete(board: BoardWithDefinition) {
  const confirmed = window.confirm(
    `Delete board "${board.title}"? This cannot be undone. Boards with cards cannot be deleted.`
  );
  if (!confirmed) return;
  try {
    await boardsStore.deleteBoard(board.id);
  } catch {
    // erro já registrado na store (ex.: board com cards)
  }
}

function handleCloseForm() {
  showForm.value = false;
  editingBoard.value = null;
}

async function handleSavedForm() {
  handleCloseForm();
  await boardsStore.fetchBoards();
}
</script>

<template>
  <div class="boards-view">
    <div class="view-header">
      <div class="header-text">
        <h2>Boards</h2>
        <p class="subtitle">
          A board defines the statuses cards can take and the transitions allowed between them.
          Associate boards with projects on each project's page.
        </p>
      </div>
      <button class="btn btn-primary" @click="handleCreate">+ New Board</button>
    </div>

    <div class="boards-grid" v-if="!boardsStore.loading && boardsStore.boards.length > 0">
      <div v-for="board in boardsStore.boards" :key="board.id" class="board-card">
        <h3>{{ board.title }}</h3>
        <div class="board-statuses">
          <span
            v-for="status in board.statuses"
            :key="status.id"
            class="status-chip"
            :style="{
              backgroundColor: status.color,
              color: '#fff',
            }"
          >
            {{ status.label }}
          </span>
        </div>
        <p class="board-transitions">{{ board.transitions.length }} transition(s)</p>
        <div class="board-actions">
          <button class="btn btn-secondary btn-small" @click="handleEdit(board)">Edit</button>
          <button class="btn btn-danger btn-small" @click="handleDelete(board)">Delete</button>
        </div>
      </div>
    </div>

    <p v-if="!boardsStore.loading && boardsStore.boards.length === 0" class="empty-state">
      No boards yet. Create your first board!
    </p>

    <p v-if="boardsStore.loading" class="loading">Loading boards...</p>

    <p v-if="boardsStore.error && !showForm" class="error">{{ boardsStore.error }}</p>

    <BoardForm
      v-if="showForm"
      :board="editingBoard ?? undefined"
      @close="handleCloseForm"
      @saved="handleSavedForm"
    />
  </div>
</template>

<style scoped>
.view-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;
  margin-bottom: 2rem;
}

.header-text h2 {
  margin: 0 0 0.25rem 0;
}

.subtitle {
  margin: 0;
  color: #666;
  font-size: 0.875rem;
  max-width: 640px;
}

.boards-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 1.5rem;
}

.board-card {
  background: white;
  border-radius: 8px;
  padding: 1.25rem;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.05);
  border: 1px solid #e0e0e0;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.board-card h3 {
  margin: 0;
  color: #333;
}

.board-statuses {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
}

.status-chip {
  font-size: 0.75rem;
  font-weight: 500;
  padding: 0.2rem 0.55rem;
  border-radius: 999px;
}

.board-transitions {
  margin: 0;
  color: #888;
  font-size: 0.8125rem;
}

.board-actions {
  display: flex;
  gap: 0.5rem;
  margin-top: auto;
}

.empty-state {
  text-align: center;
  color: #999;
  padding: 3rem;
}

.loading {
  text-align: center;
  padding: 3rem;
  color: #666;
}

.error {
  color: #d32f2f;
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
  text-decoration: none;
  display: inline-block;
}

.btn-primary {
  background: #42b883;
  color: white;
}

.btn-primary:hover {
  background: #36a070;
}

.btn-secondary {
  background: #e0e0e0;
  color: #333;
}

.btn-secondary:hover {
  background: #d0d0d0;
}

.btn-danger {
  background: #d32f2f;
  color: white;
}

.btn-danger:hover {
  background: #b71c1c;
}

.btn-small {
  padding: 0.25rem 0.75rem;
  font-size: 0.8125rem;
}
</style>
