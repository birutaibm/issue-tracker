import { test, expect } from '@playwright/test';

test.describe('Issue Tracker E2E - Critical User Flows', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
  });

  test('create project -> create card -> add comment', async ({ page }) => {
    // Create project
    await page.click('button:has-text("New Project")');
    await page.fill('input#title', 'E2E Test Project');
    await page.click('button:has-text("Create")');

    // Wait for project to appear in list
    await expect(page.locator('text=E2E Test Project').first()).toBeVisible();

    // Open project
    const projectCard = page.locator('.project-card', { hasText: 'E2E Test Project' });
    await projectCard.locator('a:has-text("Open")').first().click();
    await expect(page.locator('h2:has-text("E2E Test Project")')).toBeVisible();

    // Create card
    await page.click('button:has-text("New Card")');
    await page.fill('input#title', 'E2E Test Card');
    await page.fill(
      'textarea#content',
      '# Description\n\nThis is a test card with **markdown** content.'
    );
    await page.click('button:has-text("Create")');

    // Wait for card to appear
    await expect(page.locator('text=E2E Test Card').first()).toBeVisible();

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
    await page.click('button:has-text("New Project")');
    await page.fill('input#title', projectTitle);
    await page.click('button:has-text("Create")');
    await expect(page.locator(`text=${projectTitle}`).first()).toBeVisible();

    const projectCard = page.locator('.project-card', { hasText: projectTitle });
    await projectCard.locator('a:has-text("Open")').first().click();
    await page.click('button:has-text("New Card")');
    await page.fill('input#title', 'Comment Card');
    await page.fill('textarea#content', 'Card description');
    await page.click('button:has-text("Create")');

    const cardItem = page.locator('.card-item', { hasText: 'Comment Card' });
    await cardItem.first().click();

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
    await page.click('button:has-text("New Project")');
    await page.fill('input#title', 'Markdown Test Code');
    await page.click('button:has-text("Create")');
    await expect(page.locator('text=Markdown Test Code').first()).toBeVisible();

    const projectCard = page.locator('.project-card', { hasText: 'Markdown Test Code' });
    await projectCard.locator('a:has-text("Open")').first().click();
    await page.click('button:has-text("New Card")');
    await page.fill('input#title', 'Code Block Test');
    await page.fill('textarea#content', '```typescript\nconst hello = "world";\n```');
    await page.click('button:has-text("Create")');

    const cardItem = page.locator('.card-item', { hasText: 'Code Block Test' });
    await cardItem.first().click();

    // Verify code block rendered with syntax highlighting
    await expect(page.locator('pre code')).toContainText('const hello = "world";');
  });

  test('markdown rendering - code blocks scroll horizontally', async ({ page }) => {
    const projectTitle = `Code Overflow Test ${Date.now()}`;
    await page.click('button:has-text("New Project")');
    await page.fill('input#title', projectTitle);
    await page.click('button:has-text("Create")');
    await expect(page.locator(`text=${projectTitle}`).first()).toBeVisible();

    const projectCard = page.locator('.project-card', { hasText: projectTitle });
    await projectCard.locator('a:has-text("Open")').first().click();
    await page.click('button:has-text("New Card")');
    await page.fill('input#title', 'Overflow Card');
    const longLine = `const value = "${'x'.repeat(300)}";`;
    await page.fill('textarea#content', '```typescript\n' + longLine + '\n```');
    await page.click('button:has-text("Create")');

    const cardItem = page.locator('.card-item', { hasText: 'Overflow Card' });
    await cardItem.first().click();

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
    await page.click('button:has-text("New Project")');
    await page.fill('input#title', projectTitle);
    await page.click('button:has-text("Create")');
    await expect(page.locator(`text=${projectTitle}`).first()).toBeVisible();

    const projectCard = page.locator('.project-card', { hasText: projectTitle });
    await projectCard.locator('a:has-text("Open")').first().click();
    await page.click('button:has-text("New Card")');
    await page.fill('input#title', 'Vue Language Card');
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
    await page.fill('textarea#content', content);
    await page.click('button:has-text("Create")');

    const cardItem = page.locator('.card-item', { hasText: 'Vue Language Card' });
    await cardItem.first().click();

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
    await page.click('button:has-text("New Project")');
    await page.fill('input#title', projectTitle);
    await page.click('button:has-text("Create")');
    await expect(page.locator(`text=${projectTitle}`).first()).toBeVisible();

    const projectCard = page.locator('.project-card', { hasText: projectTitle });
    await projectCard.locator('a:has-text("Open")').first().click();
    await page.click('button:has-text("New Card")');
    await page.fill('input#title', 'Mermaid Card');
    await page.fill('textarea#content', '```mermaid\ngraph TD\n    A --> B\n```');
    await page.click('button:has-text("Create")');

    const cardItem = page.locator('.card-item', { hasText: 'Mermaid Card' });
    await cardItem.first().click();

    // Verify mermaid diagram rendered as SVG
    await expect(page.locator('.mermaid svg')).toBeVisible();
  });

  test('markdown rendering - task lists', async ({ page }) => {
    const projectTitle = `Task List Test Project ${Date.now()}`;
    await page.click('button:has-text("New Project")');
    await page.fill('input#title', projectTitle);
    await page.click('button:has-text("Create")');
    await expect(page.locator(`text=${projectTitle}`).first()).toBeVisible();

    const projectCard = page.locator('.project-card', { hasText: projectTitle });
    await projectCard.locator('a:has-text("Open")').first().click();
    await page.click('button:has-text("New Card")');
    await page.fill('input#title', 'Task List Card');
    await page.fill('textarea#content', '- [ ] Todo item\n- [x] Done item');
    await page.click('button:has-text("Create")');

    const cardItem = page.locator('.card-item', { hasText: 'Task List Card' });
    await cardItem.first().click();

    // Verify task list rendered with one checkbox per item and correct state
    const checkboxes = page.locator('.markdown-renderer input[type="checkbox"]');
    await expect(checkboxes).toHaveCount(2);
    await expect(checkboxes.nth(0)).not.toBeChecked();
    await expect(checkboxes.nth(1)).toBeChecked();
  });

  test('card status update (todo -> in_progress -> done)', async ({ page }) => {
    await page.click('button:has-text("New Project")');
    await page.fill('input#title', 'Status Test Project');
    await page.click('button:has-text("Create")');
    await expect(page.locator('text=Status Test Project').first()).toBeVisible();

    const projectCard = page.locator('.project-card', { hasText: 'Status Test Project' });
    await projectCard.locator('a:has-text("Open")').first().click();
    await page.click('button:has-text("New Card")');
    await page.fill('input#title', 'Status Card');
    await page.fill('textarea#content', 'Testing status changes');
    await page.click('button:has-text("Create")');

    const cardItem = page.locator('.card-item', { hasText: 'Status Card' });
    await cardItem.first().click();

    // Change status to in_progress
    await page.selectOption('.status-select', 'in_progress');
    await expect(page.locator('.status-select')).toHaveValue('in_progress');

    // Change status to done
    await page.selectOption('.status-select', 'done');
    await expect(page.locator('.status-select')).toHaveValue('done');
  });

  test('delete comment', async ({ page }) => {
    await page.click('button:has-text("New Project")');
    await page.fill('input#title', 'Comment Delete Project');
    await page.click('button:has-text("Create")');
    await expect(page.locator('text=Comment Delete Project').first()).toBeVisible();

    const projectCard = page.locator('.project-card', { hasText: 'Comment Delete Project' });
    await projectCard.locator('a:has-text("Open")').first().click();
    await page.click('button:has-text("New Card")');
    await page.fill('input#title', 'Card With Comment');
    await page.fill('textarea#content', 'Card description');
    await page.click('button:has-text("Create")');
    await expect(page.locator('text=Card With Comment').first()).toBeVisible();

    const cardItem = page.locator('.card-item', { hasText: 'Card With Comment' });
    await cardItem.first().click();
    await expect(page.locator('h2:has-text("Card With Comment")')).toBeVisible();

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
    await page.click('button:has-text("New Project")');
    await page.fill('input#title', 'Card Delete Project');
    await page.click('button:has-text("Create")');
    await expect(page.locator('text=Card Delete Project').first()).toBeVisible();

    const projectCard = page.locator('.project-card', { hasText: 'Card Delete Project' });
    await projectCard.locator('a:has-text("Open")').first().click();
    await page.click('button:has-text("New Card")');
    await page.fill('input#title', 'Card to Delete');
    await page.fill('textarea#content', 'This card will be deleted');
    await page.click('button:has-text("Create")');
    await expect(page.locator('text=Card to Delete').first()).toBeVisible();

    const cardItem = page.locator('.card-item', { hasText: 'Card to Delete' });
    await cardItem.first().click();
    await expect(page.locator('h2:has-text("Card to Delete")')).toBeVisible();

    await page.evaluate(() => {
      window.confirm = () => true;
    });
    await page.click('button:has-text("Delete")');
    await expect(page.locator('h2:has-text("Card to Delete")')).not.toBeVisible();
    await expect(page.locator('h2')).toContainText('Card Delete Project');
  });

  test('delete project', async ({ page }) => {
    await page.click('button:has-text("New Project")');
    await page.fill('input#title', 'Project to Delete');
    await page.click('button:has-text("Create")');
    await expect(page.locator('text=Project to Delete').first()).toBeVisible();

    const projectCard = page.locator('.project-card', { hasText: 'Project to Delete' });
    await projectCard.locator('a:has-text("Open")').first().click();
    await page.click('button:has-text("New Card")');
    await page.fill('input#title', 'Card inside deleted project');
    await page.fill('textarea#content', 'This card goes away too');
    await page.click('button:has-text("Create")');
    await expect(page.locator('text=Card inside deleted project').first()).toBeVisible();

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
    await page.click('button:has-text("New Project")');
    await page.fill('input#title', 'Image Test Project');
    await page.click('button:has-text("Create")');
    await expect(page.locator('text=Image Test Project').first()).toBeVisible();

    const projectCard = page.locator('.project-card', { hasText: 'Image Test Project' });
    await projectCard.locator('a:has-text("Open")').first().click();
    await page.click('button:has-text("New Card")');
    await page.fill('input#title', 'Image Card');
    await page.fill('textarea#content', '![Test Image](./test-image.png)');
    await page.click('button:has-text("Create")');

    const cardItem = page.locator('.card-item', { hasText: 'Image Card' });
    await cardItem.first().click();

    // Verify image tag has correct asset API URL
    const img = page.locator('img[src*="/api/projects/"]').first();
    await expect(img).toHaveAttribute('src', /\/api\/projects\/.*\/assets\/.*\/test-image\.png/);
  });

  test('navigation - back to projects list', async ({ page }) => {
    await page.click('button:has-text("New Project")');
    await page.fill('input#title', 'Nav Test Project');
    await page.click('button:has-text("Create")');
    await expect(page.locator('text=Nav Test Project').first()).toBeVisible();

    const projectCard = page.locator('.project-card', { hasText: 'Nav Test Project' });
    await projectCard.locator('a:has-text("Open")').first().click();

    // Click back link
    await page.click('a:has-text("Back to Projects")');
    await expect(page.locator('text=Nav Test Project').first()).toBeVisible();
    await expect(page.locator('h2:has-text("Projects")')).toBeVisible();
  });

  test('project card counts update', async ({ page }) => {
    const uniqueTitle = `Count Test Project ${Date.now()}`;
    await page.click('button:has-text("New Project")');
    await page.fill('input#title', uniqueTitle);
    await page.click('button:has-text("Create")');
    await expect(page.locator(`text=${uniqueTitle}`).first()).toBeVisible();

    // Check initial counts (0 todo)
    const projectCard = page.locator('.project-card', { hasText: uniqueTitle });
    await expect(projectCard.locator('.card-counts .count.todo:has-text("0 todo")')).toBeVisible();

    await projectCard.locator('a:has-text("Open")').first().click();
    await page.click('button:has-text("New Card")');
    await page.fill('input#title', 'Card 1');
    await page.fill('textarea#content', 'Description 1');
    await page.click('button:has-text("Create")');

    // Go back and verify count updated
    await page.click('a:has-text("Back to Projects")');

    // Wait for the count to update
    await page.waitForTimeout(500);

    // Re-find the project card after navigation
    const updatedProjectCard = page.locator('.project-card', { hasText: uniqueTitle });
    await expect(
      updatedProjectCard.locator('.card-counts .count.todo:has-text("1 todo")')
    ).toBeVisible();
  });

  test('edit card title and description from detail view', async ({ page }) => {
    const uniqueTitle = `Edit Card Test ${Date.now()}`;
    await page.click('button:has-text("New Project")');
    await page.fill('input#title', 'Edit Test Project');
    await page.click('button:has-text("Create")');
    await expect(page.locator('text=Edit Test Project').first()).toBeVisible();

    const projectCard = page.locator('.project-card', { hasText: 'Edit Test Project' });
    await projectCard.locator('a:has-text("Open")').first().click();
    await page.click('button:has-text("New Card")');
    await page.fill('input#title', uniqueTitle);
    await page.fill('textarea#content', 'Original description');
    await page.click('button:has-text("Create")');

    // Wait for card to appear and open detail
    await expect(page.locator(`text=${uniqueTitle}`).first()).toBeVisible();
    const cardItem = page.locator('.card-item', { hasText: uniqueTitle });
    await cardItem.first().click();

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
