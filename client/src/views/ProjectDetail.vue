<script setup lang="ts">
import { onMounted, watch, ref, computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useProjectsStore } from '@/stores/projects';
import { useCardsStore } from '@/stores/cards';
import { useBoardsStore } from '@/stores/boards';
import { useUIStore } from '@/stores/ui';
import CardForm from '@/components/CardForm.vue';
import CardList from '@/components/CardList.vue';
import RepositoryList from '@/components/RepositoryList.vue';
import ProjectBoards from '@/components/ProjectBoards.vue';
import type { BoardWithDefinition } from '@shared/types';

const route = useRoute();
const router = useRouter();
const projectsStore = useProjectsStore();
const cardsStore = useCardsStore();
const boardsStore = useBoardsStore();
const uiStore = useUIStore();

// computed: o valor capturado no setup ficaria obsoleto ao navegar entre projetos
const projectId = computed(() => Number(route.params.projectId));
const provisionalCardId = ref<number | null>(null);
const provisionalBoard = ref<BoardWithDefinition | null>(null);

const boardsWithCards = computed(() =>
  boardsStore.projectBoards.map((board) => ({
    board,
    cards: cardsStore.cards.filter((card) => card.board_id === board.id),
  }))
);

onMounted(() => {
  projectsStore.fetchProject(projectId.value);
  cardsStore.fetchCards(projectId.value);
  boardsStore.fetchProjectBoards(projectId.value);
});

watch(
  () => route.params.projectId,
  (newId) => {
    const id = Number(newId);
    projectsStore.fetchProject(id);
    cardsStore.fetchCards(id);
    boardsStore.fetchProjectBoards(id);
  }
);

async function handleCreateCard(board: BoardWithDefinition) {
  try {
    const card = await cardsStore.createProvisionalCard(projectId.value, board.id);
    provisionalCardId.value = card.id;
    provisionalBoard.value = board;
    uiStore.openModal('createCard');
  } catch (err) {
    console.error('Failed to create provisional card:', err);
  }
}

function handleCardClick(cardId: number) {
  router.push(`/projects/${projectId.value}/cards/${cardId}`);
}

async function handleDeleteProject() {
  const project = projectsStore.currentProject;
  if (!project) return;

  const confirmed = window.confirm(
    `Delete project "${project.title}" and all of its cards? This cannot be undone.`
  );
  if (!confirmed) return;

  try {
    await projectsStore.deleteProject(project.id);
    router.push('/');
  } catch (err) {
    console.error('Failed to delete project:', err);
  }
}
</script>

<template>
  <div class="project-detail-view" v-if="projectsStore.currentProject">
    <div class="view-header">
      <router-link to="/" class="back-link">← Back to Projects</router-link>
      <div class="header-actions">
        <h2>{{ projectsStore.currentProject.title }}</h2>
        <button class="btn btn-danger" @click="handleDeleteProject">Delete Project</button>
      </div>
    </div>

    <div class="project-meta">
      <span class="path">{{ projectsStore.currentProject.path }}</span>
      <span class="card-count">🗂 {{ projectsStore.cardCount }} cards</span>
    </div>

    <div v-if="cardsStore.loading && boardsStore.projectBoards.length === 0" class="loading">
      Loading cards...
    </div>

    <div v-if="!cardsStore.loading && boardsStore.projectBoards.length === 0" class="no-boards">
      <p>
        This project has no boards associated yet. Cards belong to a pair project × board, so
        associate a board below to start creating cards.
      </p>
    </div>

    <section v-for="{ board, cards } in boardsWithCards" :key="board.id" class="board-section">
      <div class="board-section-header">
        <h3 class="board-title">
          {{ board.title }}
          <span class="board-card-count">({{ cards.length }})</span>
        </h3>
        <button class="btn btn-primary btn-small" @click="handleCreateCard(board)">
          + New Card
        </button>
      </div>
      <CardList
        :cards="cards"
        :loading="cardsStore.loading"
        :statuses="board.statuses"
        @card-click="handleCardClick"
      />
    </section>

    <ProjectBoards :project-id="projectId" />

    <RepositoryList :project-id="projectId" />

    <CardForm
      v-if="uiStore.isModalOpen('createCard')"
      :project-id="projectId"
      :card-id="provisionalCardId"
      :board="provisionalBoard ?? undefined"
      @close="uiStore.closeModal('createCard')"
      @saved="uiStore.closeModal('createCard')"
    />
  </div>

  <div v-else class="loading">Loading project...</div>
</template>

<style scoped>
.view-header {
  display: flex;
  align-items: center;
  gap: 1rem;
  margin-bottom: 1.5rem;
}

.back-link {
  color: #42b883;
  text-decoration: none;
  font-size: 0.875rem;
}

.back-link:hover {
  text-decoration: underline;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 1rem;
  flex: 1;
}

.header-actions h2 {
  margin: 0;
  flex: 1;
}

.project-meta {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1.5rem;
  padding: 1rem;
  background: white;
  border-radius: 8px;
  border: 1px solid #e0e0e0;
}

.path {
  font-family: monospace;
  font-size: 0.875rem;
  color: #666;
}

.card-count {
  font-size: 0.875rem;
  padding: 0.25rem 0.5rem;
  border-radius: 4px;
  background: #f5f5f5;
}

.board-section {
  margin-bottom: 2rem;
}

.board-section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  margin-bottom: 0.75rem;
}

.board-title {
  margin: 0;
  font-size: 1.125rem;
  color: #333;
}

.board-card-count {
  color: #888;
  font-weight: 400;
  font-size: 0.875rem;
}

.no-boards {
  background: white;
  border: 1px solid #e0e0e0;
  border-radius: 8px;
  padding: 1.25rem;
  margin-bottom: 1.5rem;
  color: #666;
}

.loading {
  text-align: center;
  padding: 3rem;
  color: #666;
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

.btn-primary:hover {
  background: #36a070;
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
  font-size: 0.875rem;
}
</style>
