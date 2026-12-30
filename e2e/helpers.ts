import { expect, type Page } from '@playwright/test';

export async function createProject(page: Page, title: string) {
  // Garante que começa na lista de projetos (o teste pode estar em outra página)
  await page.goto('/');
  await page.click('button:has-text("New Project")');
  await page.fill('input#title', title);
  await page.click('button:has-text("Create")');
  await expect(page.locator(`text=${title}`).first()).toBeVisible();
}

export async function openProject(page: Page, title: string) {
  const projectCard = page.locator('.project-card', { hasText: title });
  await projectCard.locator('a:has-text("Open")').first().click();
  await expect(page.locator('h2:has-text("' + title + '")')).toBeVisible();
}

/**
 * Associa um board ao projeto aberto (página do projeto).
 * Usa o select da seção "Boards". O board 'Main' é criado pela migration.
 */
export async function associateBoard(page: Page, boardTitle: string) {
  const section = page.locator('.project-boards-section');
  await section.locator('.board-select').selectOption({ label: boardTitle });
  await section.locator('button:has-text("Add board")').click();
  await expect(section.locator('.board-item', { hasText: boardTitle }).first()).toBeVisible();
}

/** Cria um projeto, abre-o e associa o board 'Main' (statuses todo/in_progress/done). */
export async function createProjectWithMainBoard(page: Page, title: string) {
  await createProject(page, title);
  await openProject(page, title);
  await associateBoard(page, 'Main');
  // A seção de cards do board aparece com o botão "+ New Card"
  await expect(page.locator('.board-section', { hasText: 'Main' })).toBeVisible();
}

export async function createCardInBoard(
  page: Page,
  cardTitle: string,
  content = 'Card description'
) {
  await page.click('.board-section button:has-text("New Card")');
  await page.fill('input#title', cardTitle);
  await page.fill('textarea#content', content);
  await page.click('button:has-text("Create")');
  await expect(page.locator(`text=${cardTitle}`).first()).toBeVisible();
}

export async function openCard(page: Page, cardTitle: string) {
  const cardItem = page.locator('.card-item', { hasText: cardTitle });
  await cardItem.first().click();
  await expect(page.locator('h2:has-text("' + cardTitle + '")')).toBeVisible();
}
