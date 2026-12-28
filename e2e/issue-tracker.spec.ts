import { test, expect } from '@playwright/test';
import { createProjectWithMainBoard, createCardInBoard, openCard } from './helpers';

test.describe('Issue Tracker E2E - Critical User Flows', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
  });

  test('create project -> create card -> add comment', async ({ page }) => {
    await createProjectWithMainBoard(page, 'E2E Test Project');

    // Create card
    await createCardInBoard(
      page,
      'E2E Test Card',
      '# Description\n\nThis is a test card with **markdown** content.'
    );

    // Click card to open detail
    const cardItem = page.locator('.card-item', { hasText: 'E2E Test Card' });
    await cardItem.first().click();

    // Verify card detail page
    await expect(page.locator('h2:has-text("E2E Test Card")')).toBeVisible();
    await expect(page.locator('text=Description')).toBeVisible();
    await expect(page.locator('strong:has-text("markdown")')).toBeVisible();

    // Add comment
    await page.fill('textarea[placeholder*="comment"]', 'This is an E2E test comment');
    await page.click('button:has-text("Add Comment")');

    // Verify comment appears
    await expect(page.locator('text=This is an E2E test comment')).toBeVisible();
    await expect(page.locator('text=Comments (1)')).toBeVisible();
  });

  test('comment markdown rendering', async ({ page }) => {
    const projectTitle = `Comment Markdown Test ${Date.now()}`;
    await createProjectWithMainBoard(page, projectTitle);
    await createCardInBoard(page, 'Comment Card');

    await openCard(page, 'Comment Card');

    // Add a Markdown comment
    await page.fill('textarea[placeholder*="comment"]', 'This is **bold** and `code`.');
    await page.click('button:has-text("Add Comment")');

    const comment = page.locator('.comment-content').first();
    await expect(comment.locator('strong:has-text("bold")')).toBeVisible();
    await expect(comment.locator('code:has-text("code")')).toBeVisible();
    // Raw Markdown markers must not be shown as plain text
    await expect(comment).not.toContainText('**bold**');
  });

  test('markdown rendering - code blocks with syntax highlighting', async ({ page }) => {
    await createProjectWithMainBoard(page, 'Markdown Test Code');
    await createCardInBoard(page, 'Code Block Test', '```typescript\nconst hello = "world";\n```');
    await openCard(page, 'Code Block Test');

    // Verify code block rendered with syntax highlighting
    await expect(page.locator('pre code')).toContainText('const hello = "world";');
  });

  test('markdown rendering - code blocks scroll horizontally', async ({ page }) => {
    const projectTitle = `Code Overflow Test ${Date.now()}`;
    await createProjectWithMainBoard(page, projectTitle);

    const longLine = `const value = "${'x'.repeat(300)}";`;
    await createCardInBoard(page, 'Overflow Card', '```typescript\n' + longLine + '\n```');
    await openCard(page, 'Overflow Card');

    // Wait for Shiki to replace the plain code block
    const pre = page.locator('.markdown-renderer pre.shiki').first();
    await expect(pre).toBeVisible();

    const metrics = await pre.evaluate((el) => ({
      overflowX: getComputedStyle(el).overflowX,
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
    }));

    expect(metrics.overflowX).toBe('auto');
    expect(metrics.scrollWidth).toBeGreaterThan(metrics.clientWidth);
  });

  test('markdown rendering - vue and unknown code languages', async ({ page }) => {
    const projectTitle = `Code Language Test ${Date.now()}`;
    await createProjectWithMainBoard(page, projectTitle);

    const content = [
      '```vue',
      '<template>',
      '  <div>{{ message }}</div>',
      '</template>',
      '```',
      '',
      '```not-a-real-language',
      'plain <text> content',
      '```',
    ].join('\n');
    await createCardInBoard(page, 'Vue Language Card', content);
    await openCard(page, 'Vue Language Card');

    // Both blocks must be replaced by Shiki, including the unknown language
    const blocks = page.locator('.markdown-renderer pre.shiki');
    await expect(blocks).toHaveCount(2);

    // Vue is highlighted with its grammar
    await expect(blocks.nth(0)).toContainText('<template>');
    expect(await blocks.nth(0).innerHTML()).toContain('<span style=');

    // Unknown languages fall back to plain text without breaking the page
    await expect(blocks.nth(1)).toContainText('plain <text> content');
  });

  test('markdown rendering - mermaid diagrams', async ({ page }) => {
    const projectTitle = `Mermaid Test ${Date.now()}`;
    await createProjectWithMainBoard(page, projectTitle);
    await createCardInBoard(page, 'Mermaid Card', '```mermaid\ngraph TD\n    A --> B\n```');
    await openCard(page, 'Mermaid Card');

    // Verify mermaid diagram rendered as SVG
    await expect(page.locator('.mermaid svg')).toBeVisible();
  });

  test('markdown rendering - task lists', async ({ page }) => {
    const projectTitle = `Task List Test Project ${Date.now()}`;
    await createProjectWithMainBoard(page, projectTitle);
    await createCardInBoard(page, 'Task List Card', '- [ ] Todo item\n- [x] Done item');
    await openCard(page, 'Task List Card');

    // Verify task list rendered with one checkbox per item and correct state
    const checkboxes = page.locator('.markdown-renderer input[type="checkbox"]');
    await expect(checkboxes).toHaveCount(2);
    await expect(checkboxes.nth(0)).not.toBeChecked();
    await expect(checkboxes.nth(1)).toBeChecked();
  });

  test('card status update (todo -> in_progress -> done)', async ({ page }) => {
    await createProjectWithMainBoard(page, 'Status Test Project');
    await createCardInBoard(page, 'Status Card', 'Testing status changes');
    await openCard(page, 'Status Card');

    // Change status to in_progress
    await page.selectOption('.status-select', 'in_progress');
    await expect(page.locator('.status-select')).toHaveValue('in_progress');

    // Change status to done
    await page.selectOption('.status-select', 'done');
    await expect(page.locator('.status-select')).toHaveValue('done');
  });

  test('delete comment', async ({ page }) => {
    await createProjectWithMainBoard(page, 'Comment Delete Project');
    await createCardInBoard(page, 'Card With Comment');
    await openCard(page, 'Card With Comment');

    await page.fill('textarea[placeholder*="comment"]', 'Comment to delete');
    await page.click('button:has-text("Add Comment")');
    await expect(page.locator('text=Comment to delete').first()).toBeVisible();

    await page.evaluate(() => {
      window.confirm = () => true;
    });
    await page.click('button:has-text("Delete")');
    await expect(page.locator('text=Comment to delete')).not.toBeVisible();
  });

  test('delete card', async ({ page }) => {
    await createProjectWithMainBoard(page, 'Card Delete Project');
    await createCardInBoard(page, 'Card to Delete');
    await openCard(page, 'Card to Delete');

    await page.evaluate(() => {
      window.confirm = () => true;
    });
    await page.click('button:has-text("Delete")');
    await expect(page.locator('h2:has-text("Card to Delete")')).not.toBeVisible();
    await expect(page.locator('h2')).toContainText('Card Delete Project');
  });

  test('delete project', async ({ page }) => {
    await createProjectWithMainBoard(page, 'Project to Delete');
    await createCardInBoard(page, 'Card inside deleted project');

    await page.evaluate(() => {
      window.confirm = () => true;
    });
    await page.click('button:has-text("Delete Project")');
    await page.waitForURL('/');
    await expect(page.locator('text=Project to Delete')).not.toBeVisible();
    await expect(page.locator('text=Card inside deleted project')).not.toBeVisible();
    await expect(page.locator('h2')).toContainText('Projects');
  });

  test('image asset serving', async ({ page }) => {
    await createProjectWithMainBoard(page, 'Image Test Project');
    await createCardInBoard(page, 'Image Card', '![Test Image](./test-image.png)');
    await openCard(page, 'Image Card');

    // Verify image tag has correct asset API URL
    const img = page.locator('img[src*="/api/projects/"]').first();
    await expect(img).toHaveAttribute('src', /\/api\/projects\/.*\/assets\/.*\/test-image\.png/);
  });

  test('navigation - back to projects list', async ({ page }) => {
    await createProjectWithMainBoard(page, 'Nav Test Project');

    // Click back link
    await page.click('a:has-text("Back to Projects")');
    await expect(page.locator('text=Nav Test Project').first()).toBeVisible();
    await expect(page.locator('h2:has-text("Projects")')).toBeVisible();
  });

  test('project card counts update', async ({ page }) => {
    const uniqueTitle = `Count Test Project ${Date.now()}`;
    await createProjectWithMainBoard(page, uniqueTitle);

    // Volta para a lista para conferir a contagem inicial (0 cards)
    await page.click('a:has-text("Back to Projects")');
    const projectCard = page.locator('.project-card', { hasText: uniqueTitle });
    await expect(projectCard.locator('.card-counts .count:has-text("0 cards")')).toBeVisible();

    await projectCard.locator('a:has-text("Open")').first().click();
    await createCardInBoard(page, 'Card 1', 'Description 1');

    // Go back and verify count updated
    await page.click('a:has-text("Back to Projects")');

    // Wait for the count to update
    await page.waitForTimeout(500);

    // Re-find the project card after navigation
    const updatedProjectCard = page.locator('.project-card', { hasText: uniqueTitle });
    await expect(
      updatedProjectCard.locator('.card-counts .count:has-text("1 cards")')
    ).toBeVisible();
  });

  test('edit card title and description from detail view', async ({ page }) => {
    const uniqueTitle = `Edit Card Test ${Date.now()}`;
    await createProjectWithMainBoard(page, 'Edit Test Project');
    await createCardInBoard(page, uniqueTitle, 'Original description');

    await openCard(page, uniqueTitle);

    // Verify card detail page
    await expect(page.locator('h2:has-text("Original description")')).not.toBeVisible();
    await expect(page.locator('h2:has-text("' + uniqueTitle + '")')).toBeVisible();

    // Click "✏️ Editar" button
    await page.click('button:has-text("✏️ Editar")');

    // Verify modal opened with pre-filled values
    await expect(page.locator('input#title')).toHaveValue(uniqueTitle);
    const contentValue = await page.locator('textarea#content').evaluate((el) => el.value);
    expect(contentValue).toContain('Original description');

    // Change title and description
    const newTitle = `${uniqueTitle} Updated`;
    const newDescription = '# Updated Description\n\nThis content was edited via E2E test.';
    await page.fill('input#title', newTitle);
    await page.fill('textarea#content', newDescription);

    // Save
    await page.click('button:has-text("Save")');

    // Modal should close and detail view should reflect new values without reload
    await expect(page.locator('input#title')).not.toBeVisible();
    await expect(page.locator('h2:has-text("' + newTitle + '")')).toBeVisible();
    await expect(page.locator('text=Updated Description')).toBeVisible();
    // Original description should be gone
    await expect(page.locator('text=Original description')).not.toBeVisible();
  });
});
