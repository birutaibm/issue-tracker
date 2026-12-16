<script setup lang="ts">
import { ref } from 'vue';
import { useCardsStore } from '@/stores/cards';
import type { Attachment } from '@shared/types';

interface Props {
  cardId: number;
  attachments: Attachment[];
  editable?: boolean;
}

const props = defineProps<Props>();
const cardsStore = useCardsStore();

const newFile = ref<File | null>(null);
const uploading = ref(false);

function getFileIcon(mimeType: string): string {
  const base = mimeType.split(';')[0].trim().toLowerCase();
  if (base.startsWith('image/')) return '🖼️';
  if (base.startsWith('video/')) return '🎬';
  if (base === 'application/pdf') return '📄';
  if (base.includes('word') || base === 'application/msword') return '📝';
  if (base.includes('spreadsheet') || base === 'application/vnd.ms-excel') return '📊';
  if (base.includes('presentation') || base === 'application/vnd.ms-powerpoint') return '📽️';
  if (
    base.startsWith('text/') ||
    base === 'application/json' ||
    base === 'application/javascript' ||
    base === 'application/xml'
  )
    return '📃';
  return '📎';
}

function formatSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function isImage(mimeType: string): boolean {
  return mimeType.split(';')[0].trim().toLowerCase().startsWith('image/');
}

async function handleFileSelected(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;

  newFile.value = null;
  input.value = '';

  uploading.value = true;
  try {
    await cardsStore.uploadAttachment(props.cardId, file);
  } catch {
    // error already set by store
  } finally {
    uploading.value = false;
  }
}

async function handleDeleteAttachment(attachment: Attachment) {
  const confirmed = window.confirm(
    `Delete attachment "${attachment.original_filename}"? This cannot be undone.`
  );
  if (!confirmed) return;
  try {
    await cardsStore.deleteAttachment(props.cardId, attachment.id);
  } catch {
    // error already set by store
  }
}
</script>

<template>
  <div
    class="attachment-list"
    v-if="(props.attachments && props.attachments.length > 0) || props.editable"
  >
    <h3 class="attachment-title">
      {{ props.editable ? 'Anexos' : 'Anexos' }}
      <span class="attachment-count">{{ props.attachments.length }}</span>
    </h3>

    <div class="attachments-grid">
      <div class="attachment-item" v-for="attachment in props.attachments" :key="attachment.id">
        <div class="attachment-preview">
          <span class="attachment-icon">{{ getFileIcon(attachment.mime_type) }}</span>
        </div>
        <div class="attachment-info">
          <div class="attachment-name">{{ attachment.original_filename }}</div>
          <div class="attachment-saved-name">./{{ attachment.filename }}</div>
          <div class="attachment-meta">
            {{ formatSize(attachment.size) }} · {{ formatDate(attachment.created_at) }}
          </div>
        </div>
        <div class="attachment-actions">
          <a
            v-if="isImage(attachment.mime_type)"
            :href="attachment.download_url"
            target="_blank"
            rel="noopener noreferrer"
            class="image-thumbnail-link"
          >
            <img
              :src="attachment.download_url"
              :alt="attachment.original_filename"
              class="image-thumbnail"
            />
          </a>
          <a
            v-else
            :href="attachment.download_url"
            target="_blank"
            rel="noopener noreferrer"
            class="btn btn-small btn-outline"
          >
            Baixar
          </a>
          <button
            v-if="props.editable"
            class="btn btn-small btn-danger"
            @click="handleDeleteAttachment(attachment)"
          >
            Excluir
          </button>
        </div>
      </div>
    </div>

    <div v-if="props.editable" class="add-attachment">
      <label class="add-attachment-btn">
        <span>📎 Anexar arquivo</span>
        <input
          type="file"
          ref="fileInput"
          @change="handleFileSelected"
          :disabled="uploading"
          class="hidden-file-input"
        />
      </label>
      <p v-if="uploading" class="uploading">Enviando arquivo...</p>
    </div>
  </div>
</template>

<style scoped>
.attachment-list {
  margin-top: 2rem;
  padding-top: 2rem;
  border-top: 1px solid #e0e0e0;
}

.attachment-title {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin: 0 0 1rem 0;
  color: #333;
  font-size: 1rem;
}

.attachment-count {
  font-size: 0.875rem;
  color: #999;
  font-weight: normal;
}

.attachments-grid {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  margin-bottom: 1.5rem;
}

.attachment-item {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem;
  background: #fafafa;
  border: 1px solid #e0e0e0;
  border-radius: 8px;
}

.attachment-preview {
  flex-shrink: 0;
  width: 48px;
  height: 48px;
  border-radius: 6px;
  background: #e0e0e0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.5rem;
}

.attachment-info {
  flex: 1;
  min-width: 0;
}

.attachment-name {
  font-weight: 500;
  color: #333;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.attachment-saved-name {
  font-size: 0.75rem;
  color: #666;
  font-family: monospace;
  margin-top: 0.125rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.attachment-meta {
  font-size: 0.75rem;
  color: #666;
  margin-top: 0.125rem;
}

.attachment-actions {
  display: flex;
  gap: 0.5rem;
  flex-shrink: 0;
}

.image-thumbnail-link {
  display: block;
  width: 48px;
  height: 48px;
  border-radius: 6px;
  overflow: hidden;
  border: 1px solid #ddd;
  background: #fafafa;
}

.image-thumbnail {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.image-thumbnail-link:hover {
  border-color: #42b883;
}

.add-attachment {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 1rem;
  border: 2px dashed #ccc;
  border-radius: 8px;
  background: #fafafa;
}

.add-attachment-btn {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  cursor: pointer;
  border: none;
  background: none;
  color: #42b883;
  font-weight: 500;
  padding: 0;
}

.add-attachment-btn:hover {
  color: #36a070;
  text-decoration: underline;
}

.hidden-file-input {
  display: none;
}

.uploading {
  margin: 0;
  font-size: 0.875rem;
  color: #666;
  font-style: italic;
}

.btn-outline {
  background: white;
  border: 1px solid #ddd;
  color: #42b883;
}

.btn-outline:hover {
  background: #f0fdf4;
  border-color: #42b883;
}

.btn-danger {
  background: #d32f2f;
  color: white;
}

.btn-danger:hover {
  background: #b71c1c;
}

.btn-small {
  padding: 0.25rem 0.5rem;
  font-size: 0.75rem;
  border-radius: 4px;
  border: none;
  cursor: pointer;
  font-weight: 500;
}
</style>
