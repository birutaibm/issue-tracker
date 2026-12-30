<script lang="ts">
// Escopo de módulo: garante um único color picker aberto entre as instâncias
// (o <script setup> é por instância).
let closeCurrentPicker: (() => void) | null = null;
</script>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';

interface Props {
  modelValue: string;
  palette: string[];
  title?: string;
}

const props = defineProps<Props>();
const emit = defineEmits<{
  'update:modelValue': [string];
}>();

const open = ref(false);
const root = ref<HTMLElement | null>(null);

function toggle() {
  if (open.value) {
    close();
  } else {
    closeCurrentPicker?.();
    open.value = true;
    closeCurrentPicker = close;
  }
}

function close() {
  open.value = false;
  if (closeCurrentPicker === close) {
    closeCurrentPicker = null;
  }
}

function select(color: string) {
  emit('update:modelValue', color);
  close();
}

function onDocumentPointerDown(event: MouseEvent) {
  if (open.value && root.value && !root.value.contains(event.target as Node)) {
    close();
  }
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && open.value) {
    close();
    // Devolve o foco ao botão para não perder o cursor do teclado no formulário.
    root.value?.querySelector<HTMLButtonElement>('.color-button')?.focus();
  }
}

onMounted(() => document.addEventListener('pointerdown', onDocumentPointerDown));
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocumentPointerDown);
  close();
});
</script>

<template>
  <div ref="root" class="color-picker" @keydown="onKeydown">
    <button
      type="button"
      class="color-button"
      :class="{ open: open }"
      :aria-expanded="open"
      aria-haspopup="listbox"
      :title="props.title ?? `Color: ${props.modelValue}`"
      @click="toggle"
    >
      <span class="color-swatch" :style="{ backgroundColor: props.modelValue }"></span>
      <span class="color-caret" aria-hidden="true">▾</span>
    </button>

    <div v-if="open" class="color-menu" role="listbox" :aria-label="'Color'">
      <button
        v-for="color in props.palette"
        :key="color"
        type="button"
        class="color-option"
        role="option"
        :aria-selected="color === props.modelValue"
        :title="color"
        @click="select(color)"
      >
        <span
          class="color-swatch"
          :class="{ selected: color === props.modelValue }"
          :style="{ backgroundColor: color }"
        ></span>
        <span v-if="color === props.modelValue" class="color-check" aria-hidden="true">✓</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.color-picker {
  position: relative;
  display: inline-flex;
}

.color-button {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.25rem 0.35rem;
  border: 1px solid #ddd;
  border-radius: 4px;
  background: #fafafa;
  cursor: pointer;
}

.color-button:hover {
  border-color: #bbb;
}

.color-button.open {
  border-color: #42b883;
}

.color-swatch {
  display: inline-block;
  width: 1.15rem;
  height: 1.15rem;
  border-radius: 3px;
  border: 1px solid rgba(0, 0, 0, 0.15);
  flex: none;
}

.color-swatch.selected {
  outline: 2px solid #42b883;
  outline-offset: 1px;
}

.color-caret {
  font-size: 0.6rem;
  color: #888;
  line-height: 1;
}

.color-menu {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  z-index: 20;
  display: grid;
  grid-template-columns: repeat(4, auto);
  gap: 0.375rem;
  padding: 0.5rem;
  background: white;
  border: 1px solid #e0e0e0;
  border-radius: 6px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.12);
}

.color-option {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  background: none;
  border: none;
  cursor: pointer;
}

.color-option:hover .color-swatch {
  outline: 2px solid #42b883;
  outline-offset: 1px;
}

.color-check {
  position: absolute;
  right: -5px;
  bottom: -5px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 13px;
  height: 13px;
  font-size: 9px;
  line-height: 1;
  color: white;
  background: #42b883;
  border-radius: 999px;
}

.color-button:focus-visible,
.color-option:focus-visible {
  outline: 2px solid #42b883;
  outline-offset: 1px;
}
</style>
