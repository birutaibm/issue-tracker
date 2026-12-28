<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useCardsStore } from '@/stores/cards';
import { useUIStore } from '@/stores/ui';
import MarkdownRenderer from '@/components/MarkdownRenderer.vue';
import CommentList from '@/components/CommentList.vue';
import CardForm from '@/components/CardForm.vue';
import AttachmentList from '@/components/AttachmentList.vue';
import CardLinks from '@/components/CardLinks.vue';

const route = useRoute();
const router = useRouter();
const cardsStore = useCardsStore();
const uiStore = useUIStore();

const projectId = Number(route.params.projectId);
// Reativo: ao navegar entre cards (ex.: pelos links de relacionamento) o
// vue-router reaproveita este componente, e um valor capturado uma única vez
// no setup ficaria obsoleto para selects, comentários, anexos e links.
const cardId = computed(() => Number(route.params.cardId));

const statusError = ref<string | null>(null);

onMounted(() => {
  cardsStore.fetchCard(cardId.value);
  cardsStore.fetchAttachments(cardId.value);
});

watch(
  () => route.params.cardId,
  (newId) => {
    const id = Number(newId);
    statusError.value = null;
    cardsStore.fetchCard(id);
    cardsStore.fetchAttachments(id);
  }
);

function goBack() {
  router.push(`/projects/${projectId}`);
}

async function handleDeleteCard() {
  const card = cardsStore.currentCard;
  if (!card) return;

  const confirmed = window.confirm(
    `Delete card "${card.title}" and all of its comments and attachments? This cannot be undone.`
  );
  if (!confirmed) return;

  try {
    await cardsStore.deleteCard(card.id);
    goBack();
  } catch (err) {
    console.error('Failed to delete card:', err);
  }
}

function handleEditCard() {
  uiStore.openModal('editCard');
}

/** Opções do select: status atual + destinos das transições permitidas. */
const statusOptions = computed(() => {
  const card = cardsStore.currentCard;
  if (!card?.board) {
    return [{ slug: card?.status ?? '', label: card?.status ?? '' }];
  }
  const statusById = new Map(card.board.statuses.map((status) => [status.id, status]));
  const current = card.board.statuses.find((status) => status.slug === card.status);
  const reachable = new Map<number, ReturnType<typeof statusById.get>>();
  for (const transition of card.board.transitions) {
    if (current && transition.from_status_id === current.id) {
      const target = statusById.get(transition.to_status_id);
      if (target) reachable.set(target.id, target);
    }
  }
  // Mantém o status atual sempre presente (mesmo sem transições sainindo dele)
  const options = new Map<number, { slug: string; label: string }>();
  if (current) options.set(current.id, current);
  for (const status of card.board.statuses) {
    if (reachable.has(status.id)) options.set(status.id, status);
  }
  return [...options.values()];
});

async function handleStatusChange(event: Event) {
  const status = (event.target as HTMLSelectElement).value;
  statusError.value = null;
  try {
    await cardsStore.updateCard(cardId.value, { status });
  } catch (err) {
    const axiosErr = err as { response?: { data?: { error?: string } } };
    statusError.value = axiosErr?.response?.data?.error ?? 'Failed to update status';
  }
}
</script>

<template>
  <div class="card-detail-view" v-if="cardsStore.currentCard">
    <div class="view-header">
      <button class="btn btn-secondary" @click="goBack">← Back</button>
      <div class="card-header-info">
        <h2>{{ cardsStore.currentCard.title }}</h2>
        <select
          :value="cardsStore.currentCard.status"
          class="status-select"
          @change="handleStatusChange"
        >
          <option v-for="option in statusOptions" :key="option.slug" :value="option.slug">
            {{ option.label }}
          </option>
        </select>
        <button class="btn btn-primary" @click="handleEditCard">✏️ Editar</button>
        <button class="btn btn-danger" @click="handleDeleteCard">Delete</button>
      </div>
    </div>

    <p v-if="statusError" class="status-error">{{ statusError }}</p>

    <p v-if="cardsStore.currentCard.board" class="board-label">
      Board: <strong>{{ cardsStore.currentCard.board.title }}</strong>
    </p>

    <div class="card-content">
      <MarkdownRenderer
        :markdown="cardsStore.currentCard.content"
        :project-slug="cardsStore.currentCard.project_slug || ''"
        :card-slug="cardsStore.currentCard.slug || ''"
      />
    </div>

    <CardLinks
      :card-id="cardId"
      :project-id="cardsStore.currentCard.project_id"
      :links="cardsStore.currentCard.links"
      editable
    />

    <AttachmentList :card-id="cardId" :attachments="cardsStore.attachments" />

    <CommentList :card-id="cardId" :comments="cardsStore.currentCard.comments || []" />

    <CardForm
      v-if="uiStore.isModalOpen('editCard')"
      :card="cardsStore.currentCard"
      @close="uiStore.closeModal('editCard')"
      @saved="uiStore.closeModal('editCard')"
    />
  </div>

  <div v-else class="loading">Loading card...</div>
</template>

<style scoped>
.view-header {
  display: flex;
  align-items: center;
  gap: 1rem;
  margin-bottom: 2rem;
}

.card-header-info {
  display: flex;
  align-items: center;
  gap: 1rem;
  flex: 1;
}

.card-header-info h2 {
  margin: 0;
  flex: 1;
}

.status-select {
  padding: 0.5rem;
  border: 1px solid #ddd;
  border-radius: 4px;
  font-size: 0.875rem;
  background: white;
}

.status-error {
  color: #d32f2f;
  font-size: 0.875rem;
  margin: -1rem 0 1rem 0;
}

.board-label {
  color: #666;
  font-size: 0.875rem;
  margin: 0 0 1.5rem 0;
}

.card-content {
  background: white;
  border-radius: 8px;
  padding: 2rem;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.05);
  border: 1px solid #e0e0e0;
  margin-bottom: 2rem;
  min-height: 200px;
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

.btn-primary {
  background: #42b883;
  color: white;
}

.btn-primary:hover {
  background: #36a070;
}
</style>
