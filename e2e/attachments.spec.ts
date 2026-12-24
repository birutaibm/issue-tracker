import { test, expect } from '@playwright/test';

test.describe('E2E - Attachments', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
  });

  async function createProjectAndCard(
    page: import('@playwright/test').Page,
    projectTitle: string,
    cardTitle: string
  ) {
    // Create project
    await page.click('button:has-text("New Project")');
    await page.fill('input#title', projectTitle);
    await page.click('button:has-text("Create")');
    await expect(page.locator(`text=${projectTitle}`).first()).toBeVisible();

    // Open project
    const projectCard = page.locator('.project-card', { hasText: projectTitle });
    await projectCard.locator('a:has-text("Open")').first().click();
    await expect(page.locator('h2:has-text("' + projectTitle + '")')).toBeVisible();

    // Create card
    await page.click('button:has-text("New Card")');

    await page.fill('input#title', cardTitle);
    await page.fill('textarea#content', 'Card description');
    await page.click('button:has-text("Create")');

    // Modal closes, card appears in list
    await expect(page.locator(`text=${cardTitle}`).first()).toBeVisible();

    // Open card detail
    const cardItem = page.locator('.card-item', { hasText: cardTitle });
    await cardItem.first().click();
    await expect(page.locator('h2:has-text("' + cardTitle + '")')).toBeVisible();
  }

  test('upload a text attachment via card edit form and view it in card detail', async ({
    page,
  }) => {
    const projectTitle = `Attachment Project ${Date.now()}`;
    const cardTitle = 'Card with Attachment';

    await createProjectAndCard(page, projectTitle, cardTitle);

    // No attachments initially in read-only view
    await expect(page.locator('.attachment-list')).not.toBeVisible();

    // Click edit to open form with attachment section
    await page.click('button:has-text("✏️ Editar")');

    // Upload a text file via the hidden file input
    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: 'notes.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('Hello attachment world'),
    });

    // Save to persist and close modal
    await page.click('button:has-text("Save")');

    // Modal should close
    await expect(page.locator('input#title')).not.toBeVisible();

    // Attachment should appear in read-only attachment list
    await expect(page.locator('.attachment-list')).toBeVisible();
    await expect(page.locator('.attachment-name')).toHaveText('notes.txt');
    await expect(page.locator('.attachment-saved-name')).toContainText('./notes');
  });

  test('upload an image attachment and show clickable thumbnail', async ({ page }) => {
    const projectTitle = `Image Attachment Project ${Date.now()}`;
    const cardTitle = 'Card with Image';

    await createProjectAndCard(page, projectTitle, cardTitle);

    await page.click('button:has-text("✏️ Editar")');

    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: 'photo.png',
      mimeType: 'image/png',
      buffer: Buffer.from('fake-image-bytes'),
    });

    await page.click('button:has-text("Save")');

    await expect(page.locator('input#title')).not.toBeVisible();

    // Image attachment should show a clickable thumbnail link (target _blank)
    const thumbnailLink = page.locator('.image-thumbnail-link').first();
    await expect(thumbnailLink).toBeVisible();
    await expect(thumbnailLink).toHaveAttribute('target', '_blank');
    await expect(thumbnailLink).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(page.locator('.image-thumbnail')).toBeVisible();

    // No "Baixar" button for images
    await expect(page.locator('.btn-outline')).not.toBeVisible();
  });

  test('download link for non-image attachment opens in new tab', async ({ page }) => {
    const projectTitle = `Download Link Project ${Date.now()}`;
    const cardTitle = 'Card with PDF';

    await createProjectAndCard(page, projectTitle, cardTitle);

    await page.click('button:has-text("✏️ Editar")');

    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: 'document.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4 fake'),
    });

    await page.click('button:has-text("Save")');

    await expect(page.locator('input#title')).not.toBeVisible();

    // Non-image attachment should show "Baixar" link with target="_blank"
    const downloadLink = page.locator('.btn-outline').first();
    await expect(downloadLink).toBeVisible();
    await expect(downloadLink).toHaveText('Baixar');
    await expect(downloadLink).toHaveAttribute('href', /\/api\/cards\/\d+\/attachments\/\d+/);
    await expect(downloadLink).toHaveAttribute('target', '_blank');
    await expect(downloadLink).toHaveAttribute('rel', 'noopener noreferrer');

    // No thumbnail for non-image
    await expect(page.locator('.image-thumbnail-link')).not.toBeVisible();
  });

  test('delete an attachment from the card', async ({ page }) => {
    const projectTitle = `Delete Attachment Project ${Date.now()}`;
    const cardTitle = 'Card to Delete Attachment';

    await createProjectAndCard(page, projectTitle, cardTitle);

    // Open edit modal (attachment list is editable here)
    await page.click('button:has-text("✏️ Editar")');

    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: 'to-delete.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('temporary'),
    });

    // Attachment present inside the edit modal
    await expect(page.locator('.attachment-name').filter({ hasText: 'to-delete.txt' })).toHaveCount(
      2
    ); // one in the read-only list behind the modal, one in the edit modal

    // Confirm deletion dialog and click delete inside the modal
    await page.evaluate(() => {
      window.confirm = () => true;
    });

    await page.click('button:has-text("Excluir")');

    // Attachment removed from the modal's list
    await expect(page.locator('.attachment-name').filter({ hasText: 'to-delete.txt' })).toHaveCount(
      0
    );
  });
});
