import { test, expect, type Page } from '@playwright/test';

test.describe('E2E - Card links', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
  });

  async function createProject(page: Page, projectTitle: string) {
    await page.click('button:has-text("New Project")');
    await page.fill('input#title', projectTitle);
    await page.click('button:has-text("Create")');
    await expect(page.locator(`text=${projectTitle}`).first()).toBeVisible();
  }

  async function openProject(page: Page, projectTitle: string) {
    const projectCard = page.locator('.project-card', { hasText: projectTitle });
    await projectCard.locator('a:has-text("Open")').first().click();
    await expect(page.locator('h2:has-text("' + projectTitle + '")')).toBeVisible();
  }

  async function createCardInProject(page: Page, cardTitle: string) {
    await page.click('button:has-text("New Card")');
    await page.fill('input#title', cardTitle);
    await page.fill('textarea#content', 'Card description');
    await page.click('button:has-text("Create")');
    await expect(page.locator(`text=${cardTitle}`).first()).toBeVisible();
  }

  async function openCard(page: Page, cardTitle: string) {
    const cardItem = page.locator('.card-item', { hasText: cardTitle });
    await cardItem.first().click();
    await expect(page.locator('h2:has-text("' + cardTitle + '")')).toBeVisible();
  }

  async function addLink(page: Page, type: string, targetTitle: string) {
    await page.locator('.link-type-select').selectOption(type);
    await page.locator('.link-card-select').selectOption({ label: targetTitle });
    await page.click('button:has-text("Vincular")');
  }

  test('create, navigate and remove card relationships', async ({ page }) => {
    const projectTitle = `Links Project ${Date.now()}`;
    await createProject(page, projectTitle);
    await openProject(page, projectTitle);
    await createCardInProject(page, 'First Card');
    await createCardInProject(page, 'Blocked Card');
    await createCardInProject(page, 'Related Card');

    await openCard(page, 'First Card');

    // Seção de relacionamentos aparece vazia no card detalhe
    await expect(page.locator('.card-links')).toBeVisible();
    await expect(page.locator('.no-links')).toBeVisible();

    // First Card é relacionado com Related Card
    await addLink(page, 'related', 'Related Card');
    await expect(page.locator('.link-group-title', { hasText: 'Relacionados' })).toBeVisible();
    await expect(page.locator('.link-card-title', { hasText: 'Related Card' })).toBeVisible();

    // First Card bloqueia Blocked Card
    await addLink(page, 'blocks', 'Blocked Card');
    await expect(page.locator('.link-group-title', { hasText: 'Bloqueia' })).toBeVisible();
    await expect(page.locator('.link-card-title', { hasText: 'Blocked Card' })).toBeVisible();

    // Navega pelo link para o card bloqueado e vê a relação inversa
    await page.locator('.link-card', { hasText: 'Blocked Card' }).click();
    await expect(page.locator('h2:has-text("Blocked Card")')).toBeVisible();
    await expect(page.locator('.link-group-title', { hasText: 'Bloqueado por' })).toBeVisible();
    await expect(page.locator('.link-card-title', { hasText: 'First Card' })).toBeVisible();

    // A reciprocidade do related também aparece no outro card
    await page.goBack();
    await expect(page.locator('h2:has-text("First Card")')).toBeVisible();
    await page.locator('.link-card', { hasText: 'Related Card' }).click();
    await expect(page.locator('h2:has-text("Related Card")')).toBeVisible();
    await expect(page.locator('.link-group-title', { hasText: 'Relacionados' })).toBeVisible();
    await expect(page.locator('.link-card-title', { hasText: 'First Card' })).toBeVisible();

    // Remove o relacionamento a partir do card relacionado
    await page.locator('.link-remove').first().click();
    await expect(page.locator('.link-group-title', { hasText: 'Relacionados' })).not.toBeVisible();
    await expect(page.locator('.no-links')).toBeVisible();
  });

  test('hierarchy child_of sets the parent from the child side', async ({ page }) => {
    const projectTitle = `Hierarchy Project ${Date.now()}`;
    await createProject(page, projectTitle);
    await openProject(page, projectTitle);
    await createCardInProject(page, 'Parent Card');
    await createCardInProject(page, 'Child Card');

    // A partir do filho: "é subcard de" o pai
    await openCard(page, 'Child Card');
    await addLink(page, 'child_of', 'Parent Card');

    await expect(page.locator('.link-group-title', { hasText: 'Pai' })).toBeVisible();
    await expect(page.locator('.link-card-title', { hasText: 'Parent Card' })).toBeVisible();

    // Do lado do pai, o card aparece como subcard
    await page.locator('.link-card', { hasText: 'Parent Card' }).click();
    await expect(page.locator('h2:has-text("Parent Card")')).toBeVisible();
    await expect(page.locator('.link-group-title', { hasText: 'Subcards' })).toBeVisible();
    await expect(page.locator('.link-card-title', { hasText: 'Child Card' })).toBeVisible();
  });

  test('blocked_by registers the blocker from the blocked side', async ({ page }) => {
    const projectTitle = `BlockedBy Project ${Date.now()}`;
    await createProject(page, projectTitle);
    await openProject(page, projectTitle);
    await createCardInProject(page, 'Blocker Card');
    await createCardInProject(page, 'Victim Card');

    // A partir da vítima: "é bloqueado por" o bloqueador
    await openCard(page, 'Victim Card');
    await addLink(page, 'blocked_by', 'Blocker Card');

    await expect(page.locator('.link-group-title', { hasText: 'Bloqueado por' })).toBeVisible();
    await expect(page.locator('.link-card-title', { hasText: 'Blocker Card' })).toBeVisible();

    // Do lado do bloqueador, aparece em "Bloqueia"
    await page.locator('.link-card', { hasText: 'Blocker Card' }).click();
    await expect(page.locator('h2:has-text("Blocker Card")')).toBeVisible();
    await expect(page.locator('.link-group-title', { hasText: 'Bloqueia' })).toBeVisible();
    await expect(page.locator('.link-card-title', { hasText: 'Victim Card' })).toBeVisible();
  });

  test('rejects a blocking cycle with a clear error message', async ({ page }) => {
    const projectTitle = `Cycle Project ${Date.now()}`;
    await createProject(page, projectTitle);
    await openProject(page, projectTitle);
    await createCardInProject(page, 'Card One');
    await createCardInProject(page, 'Card Two');

    // Card One bloqueia Card Two
    await openCard(page, 'Card One');
    await addLink(page, 'blocks', 'Card Two');
    await expect(page.locator('.link-group-title', { hasText: 'Bloqueia' })).toBeVisible();

    // Navega para o Card Two pelo próprio link de bloqueio
    await page.locator('.link-card', { hasText: 'Card Two' }).click();
    await expect(page.locator('h2:has-text("Card Two")')).toBeVisible();

    // Tentar o inverso (Card Two bloqueia Card One) deve mostrar o erro do backend
    await addLink(page, 'blocks', 'Card One');
    await expect(page.locator('.link-error')).toBeVisible();
    await expect(page.locator('.link-error')).toContainText('cycle of blocked cards');
  });
});
