<script setup lang="ts">
import { ref } from 'vue';
import { useCardsStore } from '@/stores/cards';
import type { Attachment } from '@shared/types';

interface Props {
  cardId: number;
  attachments: Attachment[];
}

const props = defineProps<Props>();
const cardsStore = useCardsStore();

const newFile = ref<File | null>(null);
const uploading = ref(false);

const IMAGE_MIME_PREFIX = 'image/';

function isImage(mimeType: string) {
  return mimeType.startsWith(IMAGE_MIME_PREFIX);
}

function formatSize(bytes: number) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

async function handleSelectFile(event: Event) {
  const input = event.target as HTMLInputElement;
  if (input.files?.length) {
    newFile.value = input.files[0];
  }
}

async function handleUpload() {
  if (!newFile.value) return;
  uploading.value = true;
  try {
    await cardsStore.uploadAttachment(props.cardId, newFile.value);
    newFile.value = null;
    const input = document.querySelector('input[type=file]') as HTMLInputElement;
    if (input) input.value = '';
    await cardsStore.fetchAttachments(props.cardId);
    if (cardsStore.currentCard?.id === props.cardId) {
      cardsStore.fetchCard(props.cardId);
    }
  } catch (err) {
    console.error('Failed to upload attachment:', err);
  } finally {
    uploading.value = false;
  }
}

async function handleRemoveAttachment(attachment: Attachment) {
  const confirmed = window.confirm(
    `Delete attachment "${attachment.original_filename}"? This cannot be undone.`
  );
  if (!confirmed) return;

  try {
    await cardsStore.deleteAttachment(props.cardId, attachment.id);
    await cardsStore.fetchAttachments(props.cardId);
    if (cardsStore.currentCard?.id === props.cardId) {
      cardsStore.fetchCard(props.cardId);
    }
  } catch (err) {
    console.error('Failed to delete attachment:', err);
  }
}
</script>

<template>
  <div class="attachment-list">
    <h3>Attachments ({{ props.attachments.length }})</h3>

    <div class="attachments" v-if="props.attachments.length > 0">
      <div class="attachment" v-for="attachment in props.attachments" :key="attachment.id">
        <div class="attachment-info">
          <span class="attachment-name">{{ attachment.original_filename }}</span>
          <span class="attachment-size">{{ formatSize(attachment.size) }}</span>
          <span class="attachment-mime">{{ attachment.mime_type }}</span>
        </div>
        <div class="attachment-actions">
          <a
            v-if="isImage(attachment.mime_type)"
            :href="attachment.download_url"
            :target="'_blank'"
            :title="attachment.original_filename"
            class="attachment-link"
          >
            View image
          </a>
          <a v-else :href="attachment.download_url" download class="attachment-link"> Download </a>
          <button class="btn btn-danger btn-small" @click="handleRemoveAttachment(attachment)">
            Remove
          </button>
        </div>
      </div>
    </div>

    <p v-else class="no-attachments">No attachments yet.</p>

    <div class="add-attachment">
      <input type="file" @change="handleSelectFile" class="file-input" />
      <button class="btn btn-primary" @click="handleUpload" :disabled="uploading || !newFile">
        {{ uploading ? 'Uploading...' : 'Attach' }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.attachment-list {
  margin-top: 2rem;
  padding-top: 2rem;
  border-top: 1px solid #e0e0e0;
}

.attachment-list h3 {
  margin: 0 0 1rem 0;
  color: #333;
}

.attachments {
  margin-bottom: 1.5rem;
}

.attachment {
  background: #fafafa;
  border-radius: 8px;
  padding: 1rem;
  margin-bottom: 0.75rem;
  border: 1px solid #e0e0e0;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.attachment-info {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  flex: 1;
}

.attachment-name {
  font-weight: 500;
  color: #333;
}

.attachment-size,
.attachment-mime {
  font-size: 0.75rem;
  color: #999;
}

.attachment-actions {
  display: flex;
  gap: 0.5rem;
  flex-shrink: 0;
}

.attachment-link {
  font-size: 0.75rem;
  color: #42b883;
  text-decoration: none;
  padding: 0.25rem 0.5rem;
  border: 1px solid #42b883;
  border-radius: 4px;
}

.attachment-link:hover {
  background: #e7f7f1;
}

.btn-small {
  padding: 0.25rem 0.5rem;
  font-size: 0.75rem;
}

.no-attachments {
  color: #999;
  font-style: italic;
  margin: 1rem 0;
}

.add-attachment {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.file-input {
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
  align-self: flex-start;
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

.btn-danger {
  background: #d32f2f;
  color: white;
}

.btn-danger:hover:not(:disabled) {
  background: #b71c1c;
}
</style>
