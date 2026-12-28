<script setup lang="ts">
import { ref, onMounted, watch, computed } from 'vue';
import { useCardsStore } from '@/stores/cards';
import type { CreateCardInput, Attachment, BoardWithDefinition } from '@shared/types';
import AttachmentList from './AttachmentList.vue';

interface Props {
  projectId: number;
  cardId?: number;
  /** Board ao qual o card novo pertence (exibido no cabeçalho do modal). */
  board?: BoardWithDefinition;
  card?: {
    id: number;
    title: string;
    content: string;
  };
}

interface Emits {
  close: [];
  saved: [];
}

const props = defineProps<Props>();
const emit = defineEmits<Emits>();

const cardsStore = useCardsStore();
const title = ref('');
const content = ref('');
const loading = ref(false);
const error = ref<string | null>(null);

const isProvisional = !!props.cardId;
const isEditing = !!props.card;

const cardId = computed(() => {
  if (isEditing && props.card) return props.card.id;
  if (isProvisional) return props.cardId;
  return undefined;
});

if (isEditing && props.card) {
  title.value = props.card.title;
  content.value = props.card.content;
}

onMounted(() => {
  if (cardId.value) {
    cardsStore.fetchAttachments(cardId.value);
  }
});

watch(cardId, (newId) => {
  if (newId) cardsStore.fetchAttachments(newId);
});

async function handleSubmit() {
  if (!title.value.trim()) {
    error.value = 'Title is required';
    return;
  }

  loading.value = true;
  error.value = null;

  try {
    if (isProvisional) {
      // Finalize a provisional card: PATCH with title + content. The status
      // final é o status inicial do board, derivado pelo backend.
      await cardsStore.updateCard(props.cardId!, {
        title: title.value.trim(),
        content: content.value,
      });
    } else if (isEditing && props.card) {
      await cardsStore.updateCard(props.card.id, {
        title: title.value.trim(),
        content: content.value,
      });
    } else {
      const input: CreateCardInput = {
        title: title.value.trim(),
        description: content.value,
        board_id: props.board!.id,
      };
      await cardsStore.createCard(props.projectId, input);
    }
    emit('saved');
  } catch {
    error.value = isProvisional
      ? 'Failed to create card'
      : isEditing
        ? 'Failed to update card'
        : 'Failed to create card';
  } finally {
    loading.value = false;
  }
}

async function handleCancel() {
  if (isProvisional) {
    // Delete the provisional card
    await cardsStore.deleteCard(props.cardId!);
  }
  emit('close');
}
</script>

<template>
  <div class="modal-overlay" @click="emit('close')">
    <div class="modal modal-large" @click.stop>
      <div class="modal-header">
        <div>
          <h3>{{ isProvisional ? 'Create Card' : isEditing ? 'Edit Card' : 'Create Card' }}</h3>
          <p v-if="props.board && !isEditing" class="board-hint">
            on board <strong>{{ props.board.title }}</strong>
          </p>
        </div>
        <button class="modal-close" @click="emit('close')">×</button>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <label for="title">Title</label>
          <input
            id="title"
            v-model="title"
            type="text"
            placeholder="Enter card title"
            :disabled="loading"
          />
        </div>
        <div class="form-group">
          <label for="content">Description (Markdown)</label>
          <textarea
            id="content"
            v-model="content"
            rows="10"
            placeholder="Enter card description in Markdown..."
            :disabled="loading"
          ></textarea>
        </div>
        <p v-if="error" class="error">{{ error }}</p>

        <AttachmentList :card-id="cardId" :attachments="cardsStore.attachments" :editable="true" />
      </div>
      <div class="modal-footer">
        <button class="btn btn-secondary" @click="handleCancel" :disabled="loading">Cancel</button>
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
  max-width: 800px;
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 1rem;
}

.modal-header h3 {
  margin: 0;
}

.board-hint {
  margin: 0.25rem 0 0 0;
  font-size: 0.8125rem;
  color: #888;
  font-weight: 400;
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
  margin-bottom: 1rem;
}

.form-group label {
  display: block;
  margin-bottom: 0.5rem;
  font-weight: 500;
}

.form-group input,
.form-group textarea {
  width: 100%;
  padding: 0.5rem;
  border: 1px solid #ddd;
  border-radius: 4px;
  font-size: 1rem;
  box-sizing: border-box;
  font-family: inherit;
}

.form-group input:focus,
.form-group textarea:focus {
  outline: none;
  border-color: #42b883;
  box-shadow: 0 0 0 2px rgba(66, 184, 131, 0.2);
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
</style>
