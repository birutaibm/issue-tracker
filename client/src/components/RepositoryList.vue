<script setup lang="ts">
import { ref, onMounted, watch } from 'vue';
import { useRepositoriesStore } from '@/stores/repositories';
import type { Repository } from '@shared/types';

interface Props {
  projectId: number;
}

const props = defineProps<Props>();

const repositoriesStore = useRepositoriesStore();

const remoteUrl = ref('');
const description = ref('');
const adding = ref(false);
const addError = ref<string | null>(null);

async function load() {
  await repositoriesStore.fetchRepositories(props.projectId).catch(() => {
    // erro já registrado na store
  });
}

onMounted(() => {
  load();
});

watch(
  () => props.projectId,
  () => {
    remoteUrl.value = '';
    description.value = '';
    addError.value = null;
    load();
  }
);

async function handleAdd() {
  if (!remoteUrl.value.trim() || !description.value.trim()) {
    addError.value = 'Remote url and description are required';
    return;
  }
  addError.value = null;
  adding.value = true;
  try {
    await repositoriesStore.createRepository(props.projectId, {
      project_id: props.projectId,
      remote_url: remoteUrl.value.trim(),
      description: description.value.trim(),
    });
    remoteUrl.value = '';
    description.value = '';
  } catch {
    addError.value = repositoriesStore.error ?? 'Failed to add repository';
  } finally {
    adding.value = false;
  }
}

async function handleRemove(repository: Repository) {
  const confirmed = window.confirm(
    `Remove repository "${repository.remote_url}" from this project?`
  );
  if (!confirmed) return;
  try {
    await repositoriesStore.removeRepository(repository.id);
  } catch {
    // erro já registrado na store
  }
}
</script>

<template>
  <div class="repositories-section">
    <h3>Repositories</h3>

    <div v-if="repositoriesStore.loading" class="loading">Loading repositories...</div>

    <ul v-else-if="repositoriesStore.repositories.length > 0" class="repository-list">
      <li
        v-for="repository in repositoriesStore.repositories"
        :key="repository.id"
        class="repository-item"
      >
        <div class="repository-info">
          <span class="remote-url">{{ repository.remote_url }}</span>
          <span class="description">{{ repository.description }}</span>
        </div>
        <button class="btn btn-danger btn-small" @click="handleRemove(repository)">Remove</button>
      </li>
    </ul>

    <p v-else class="empty-state">No repositories associated with this project.</p>

    <div class="add-repository">
      <input
        v-model="remoteUrl"
        type="text"
        placeholder="Remote url (git remote get-url origin)"
        class="remote-input"
      />
      <input v-model="description" type="text" placeholder="Short description" class="desc-input" />
      <button class="btn btn-primary btn-small" @click="handleAdd" :disabled="adding">
        {{ adding ? 'Adding...' : 'Add repository' }}
      </button>
    </div>
    <p v-if="addError" class="error">{{ addError }}</p>
    <p v-if="repositoriesStore.error && !addError" class="error">{{ repositoriesStore.error }}</p>
  </div>
</template>

<style scoped>
.repositories-section {
  margin-top: 1.5rem;
  padding: 1rem;
  background: white;
  border-radius: 8px;
  border: 1px solid #e0e0e0;
}

.repositories-section h3 {
  margin: 0 0 1rem 0;
}

.repository-list {
  list-style: none;
  padding: 0;
  margin: 0 0 1rem 0;
}

.repository-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  padding: 0.5rem 0;
  border-bottom: 1px solid #eee;
}

.repository-item:last-child {
  border-bottom: none;
}

.repository-info {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  overflow: hidden;
}

.remote-url {
  font-family: monospace;
  font-size: 0.875rem;
  word-break: break-all;
}

.description {
  font-size: 0.875rem;
  color: #666;
}

.add-repository {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.remote-input {
  flex: 2;
  min-width: 200px;
  padding: 0.5rem;
  border: 1px solid #ddd;
  border-radius: 4px;
}

.desc-input {
  flex: 1;
  min-width: 160px;
  padding: 0.5rem;
  border: 1px solid #ddd;
  border-radius: 4px;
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
