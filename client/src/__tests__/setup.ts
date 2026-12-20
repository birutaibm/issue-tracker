import { vi } from 'vitest';

// Mock do axios (api client) para evitar requisições reais
vi.mock('@/api/client', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
    patch: vi.fn(),
  },
}));

// Mock de window.confirm para evitar diálogos reais nos testes
Object.defineProperty(window, 'confirm', {
  writable: true,
  value: vi.fn(() => true),
});
