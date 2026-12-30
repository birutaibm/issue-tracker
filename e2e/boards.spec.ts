import { test, expect, type Page } from '@playwright/test';
import { createProject, openProject, associateBoard, createProjectWithMainBoard } from './helpers';

test.describe('E2E - Boards', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
  });

  /**
   * Cria um board via tela com statuses todo -> in_progress -> resolved e
   * apenas as transições de avanço (todo→in_progress, in_progress→resolved).
   * Os testes compartilham o banco: o título deve ser único.
   */
  async function createForwardBoard(page: Page, boardTitle: string) {
    await page.click('a:has-text("Boards")');
    await page.click('button:has-text("New Board")');

    await page.fill('input#board-title', boardTitle);

    // O formulário abre com os statuses default: Todo, In Progress, Done.
    // Renomeia o terceiro status para Resolved (label + slug).
    const thirdRow = page.locator('.status-row').nth(2);
    await thirdRow.locator('.status-label').fill('Resolved');
    await thirdRow.locator('.status-slug').fill('resolved');

    // Transições default: todas liberadas (6). Deixa apenas as de avanço.
    // Matriz: linhas = origem, colunas = destino (excluindo a diagonal).
    const rows = page.locator('.transitions-matrix tbody tr');
    await rows.nth(0).locator('td input[type="checkbox"]').nth(1).click(); // todo -> resolved OFF
    await rows.nth(1).locator('td input[type="checkbox"]').nth(0).click(); // in_progress -> todo OFF
    await rows.nth(2).locator('td input[type="checkbox"]').nth(0).click(); // resolved -> todo OFF
    await rows.nth(2).locator('td input[type="checkbox"]').nth(1).click(); // resolved -> in_progress OFF

    await page.click('button:has-text("Create")');
    await expect(page.locator('.modal-overlay')).not.toBeVisible();

    const boardCard = page.locator('.board-card', { hasText: boardTitle });
    await expect(boardCard).toBeVisible();
    await expect(boardCard.locator('.status-chip', { hasText: 'Resolved' })).toBeVisible();
    await expect(boardCard.locator('.board-transitions')).toHaveText('2 transition(s)');
    return boardCard;
  }

  test('create a board with custom statuses and transitions', async ({ page }) => {
    await createForwardBoard(page, `Support ${Date.now()}`);
  });

  test('status colors are picked with the swatch picker and shown when closed', async ({
    page,
  }) => {
    await page.click('a:has-text("Boards")');
    await page.click('button:has-text("New Board")');
    const boardTitle = `Colors ${Date.now()}`;
    await page.fill('input#board-title', boardTitle);

    // Abre o picker do primeiro status e escolhe a cor #9c27b0 (4ª da paleta)
    const firstRow = page.locator('.status-row').nth(0);
    await firstRow.locator('.color-button').click();
    await expect(page.locator('.color-menu')).toBeVisible();
    await page.locator('.color-option').nth(3).click();
    await expect(page.locator('.color-menu')).not.toBeVisible();
    // A amostra do botão fechado exibe a cor escolhida
    await expect(firstRow.locator('.color-button .color-swatch')).toHaveAttribute(
      'style',
      /rgb\(156,\s*39,\s*176\)|#9c27b0/i
    );

    // Apenas um picker aberto por vez: abrir o do segundo status fecha o primeiro
    const secondRow = page.locator('.status-row').nth(1);
    await secondRow.locator('.color-button').click();
    await expect(page.locator('.color-menu')).toHaveCount(1);
    await page.locator('.color-option').nth(4).click(); // #e91e63

    await page.click('button:has-text("Create")');
    await expect(page.locator('.modal-overlay')).not.toBeVisible();

    // Os chips de status do board criado refletem as cores escolhidas
    const boardCard = page.locator('.board-card', { hasText: boardTitle });
    await expect(boardCard.locator('.status-chip', { hasText: 'Todo' })).toHaveAttribute(
      'style',
      /rgb\(156,\s*39,\s*176\)|#9c27b0/i
    );
    await expect(boardCard.locator('.status-chip', { hasText: 'In Progress' })).toHaveAttribute(
      'style',
      /rgb\(233,\s*30,\s*99\)|#e91e63/i
    );
  });

  test('cards are grouped by board and statuses follow the board transitions', async ({ page }) => {
    const boardTitle = `Support ${Date.now()}`;
    await createForwardBoard(page, boardTitle);

    const projectTitle = `Grouped Project ${Date.now()}`;
    await createProject(page, projectTitle);
    await openProject(page, projectTitle);

    await associateBoard(page, 'Main');
    await associateBoard(page, boardTitle);

    const mainSection = page.locator('.board-section').filter({ hasText: 'Main' });
    const supportSection = page.locator('.board-section').filter({ hasText: boardTitle });

    // Um card em cada board
    await mainSection.locator('button:has-text("New Card")').click();
    await page.fill('input#title', 'Main Card');
    await page.fill('textarea#content', 'Description in Main');
    await page.click('button:has-text("Create")');
    await expect(mainSection.locator('.card-item', { hasText: 'Main Card' })).toBeVisible();
    await expect(supportSection.locator('.card-item')).toHaveCount(0);

    await supportSection.locator('button:has-text("New Card")').click();
    await page.fill('input#title', 'Support Card');
    await page.fill('textarea#content', 'Description in Support');
    await page.click('button:has-text("Create")');
    await expect(supportSection.locator('.card-item', { hasText: 'Support Card' })).toBeVisible();
    // O status aparece com o label do board
    await expect(supportSection.locator('.card-status', { hasText: 'Todo' })).toBeVisible();
    await expect(mainSection.locator('.card-item')).toHaveCount(1);

    // Detalhe: transições do board só permitem avançar
    await supportSection.locator('.card-item', { hasText: 'Support Card' }).click();
    await expect(page.locator('h2:has-text("Support Card")')).toBeVisible();

    const select = page.locator('.status-select');
    const options = select.locator('option');
    await expect(options).toHaveCount(2); // Todo + In Progress (resolved não é alcançável)
    await select.selectOption('in_progress');
    await expect(select).toHaveValue('in_progress');

    // Agora resolved se torna alcançável
    await expect(options).toHaveCount(2); // In Progress + Resolved
    await select.selectOption('resolved');
    await expect(select).toHaveValue('resolved');
  });

  test('removing a board with cards from a project is rejected', async ({ page }) => {
    const boardTitle = `Support ${Date.now()}`;
    await createForwardBoard(page, boardTitle);

    const projectTitle = `Dissociate Project ${Date.now()}`;
    await createProject(page, projectTitle);
    await openProject(page, projectTitle);
    await associateBoard(page, boardTitle);

    const section = page.locator('.board-section').filter({ hasText: boardTitle });
    await section.locator('button:has-text("New Card")').click();
    await page.fill('input#title', 'Blocking Card');
    await page.fill('textarea#content', 'Description');
    await page.click('button:has-text("Create")');
    await expect(section.locator('.card-item', { hasText: 'Blocking Card' })).toBeVisible();

    // Tenta remover o board do projeto: bloqueado por haver cards
    await page.evaluate(() => {
      window.confirm = () => true;
    });
    const boardsSection = page.locator('.project-boards-section');
    await boardsSection
      .locator('.board-item')
      .filter({ hasText: boardTitle })
      .locator('button:has-text("Remove")')
      .click();
    await expect(boardsSection.locator('.error')).toContainText(/cannot be removed from project/);
  });

  test('removing a status in use by cards is rejected in the board editor', async ({ page }) => {
    const boardTitle = `Support ${Date.now()}`;
    await createForwardBoard(page, boardTitle);

    const projectTitle = `Status In Use ${Date.now()}`;
    await createProject(page, projectTitle);
    await openProject(page, projectTitle);
    await associateBoard(page, boardTitle);

    const section = page.locator('.board-section').filter({ hasText: boardTitle });
    await section.locator('button:has-text("New Card")').click();
    await page.fill('input#title', 'Card on todo');
    await page.fill('textarea#content', 'Description');
    await page.click('button:has-text("Create")');
    await expect(section.locator('.card-item', { hasText: 'Card on todo' })).toBeVisible();

    // Edita o board e tenta remover o status 'todo' (em uso)
    await page.click('a:has-text("Boards")');
    await page
      .locator('.board-card', { hasText: boardTitle })
      .locator('button:has-text("Edit")')
      .click();
    await page.locator('.status-row').nth(0).locator('.btn-remove').click();
    await page.click('button:has-text("Save")');
    await expect(page.locator('.modal .error')).toContainText(/Status 'todo' cannot be removed/);

    // Cancela sem salvar
    await page.click('button:has-text("Cancel")');
    await expect(page.locator('.modal-overlay')).not.toBeVisible();
  });

  test('editing a board adds a status and a transition', async ({ page }) => {
    const boardTitle = `Support ${Date.now()}`;
    await createForwardBoard(page, boardTitle);

    const boardCard = page.locator('.board-card', { hasText: boardTitle });
    await boardCard.locator('button:has-text("Edit")').click();

    const renamedTitle = `${boardTitle} v2`;
    await page.fill('input#board-title', renamedTitle);
    await page.click('button:has-text("Add status")');
    const newRow = page.locator('.status-row').nth(3);
    await newRow.locator('.status-label').fill('Reopened');
    await newRow.locator('.status-slug').fill('reopened');

    // resolved -> reopened
    await page
      .locator('.transitions-matrix tbody tr')
      .nth(2)
      .locator('td input[type="checkbox"]')
      .nth(2)
      .click();

    await page.click('button:has-text("Save")');
    await expect(page.locator('.modal-overlay')).not.toBeVisible();

    const updatedCard = page.locator('.board-card', { hasText: renamedTitle });
    await expect(updatedCard).toBeVisible();
    await expect(updatedCard.locator('.status-chip', { hasText: 'Reopened' })).toBeVisible();
    await expect(updatedCard.locator('.board-transitions')).toHaveText('3 transition(s)');
  });

  test('deleting a board is blocked while it has cards and works when empty', async ({ page }) => {
    const boardTitle = `Support ${Date.now()}`;
    await createForwardBoard(page, boardTitle);

    const projectTitle = `Delete Board Project ${Date.now()}`;
    await createProject(page, projectTitle);
    await openProject(page, projectTitle);
    await associateBoard(page, boardTitle);

    const section = page.locator('.board-section').filter({ hasText: boardTitle });
    await section.locator('button:has-text("New Card")').click();
    await page.fill('input#title', 'Board Card');
    await page.fill('textarea#content', 'Description');
    await page.click('button:has-text("Create")');
    await expect(section.locator('.card-item', { hasText: 'Board Card' })).toBeVisible();

    // Exclusão bloqueada na página Boards
    await page.click('a:has-text("Boards")');
    await page.evaluate(() => {
      window.confirm = () => true;
    });
    await page
      .locator('.board-card', { hasText: boardTitle })
      .locator('button:has-text("Delete")')
      .click();
    await expect(page.locator('.boards-view .error')).toContainText(/cannot be deleted/);
    await expect(page.locator('.board-card', { hasText: boardTitle })).toBeVisible();

    // Um board vazio pode ser excluído
    const tempTitle = `Temp Board ${Date.now()}`;
    await page.click('button:has-text("New Board")');
    await page.fill('input#board-title', tempTitle);
    await page.locator('.status-row').nth(1).locator('.btn-remove').click();
    await page
      .locator('.transitions-matrix tbody tr')
      .nth(0)
      .locator('td input[type="checkbox"]')
      .nth(0)
      .click();
    await page.click('button:has-text("Create")');
    await expect(page.locator('.board-card', { hasText: tempTitle })).toBeVisible();

    await page
      .locator('.board-card', { hasText: tempTitle })
      .locator('button:has-text("Delete")')
      .click();
    await expect(page.locator('.board-card', { hasText: tempTitle })).toHaveCount(0);
  });

  test('cards of a project without boards show the onboarding message', async ({ page }) => {
    const projectTitle = `Empty Boards ${Date.now()}`;
    await createProject(page, projectTitle);
    await openProject(page, projectTitle);

    await expect(page.locator('.no-boards')).toBeVisible();
  });

  test('project keeps working with the Main board from the migration', async ({ page }) => {
    const projectTitle = `Main Board ${Date.now()}`;
    await createProjectWithMainBoard(page, projectTitle);

    const section = page.locator('.board-section').filter({ hasText: 'Main' });
    await section.locator('button:has-text("New Card")').click();
    await page.fill('input#title', 'Classic Card');
    await page.fill('textarea#content', 'Description');
    await page.click('button:has-text("Create")');
    await expect(section.locator('.card-item', { hasText: 'Classic Card' })).toBeVisible();
  });
});
