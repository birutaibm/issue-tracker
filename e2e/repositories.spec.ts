import { test, expect } from '@playwright/test';

test.describe('Repositories E2E', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
  });

  async function createProject(page, title: string) {
    await page.click('button:has-text("New Project")');
    await page.fill('input#title', title);
    await page.click('button:has-text("Create")');
    await expect(page.locator(`text=${title}`).first()).toBeVisible();

    const projectCard = page.locator('.project-card', { hasText: title });
    await projectCard.locator('a:has-text("Open")').first().click();
    await expect(page.locator(`h2:has-text("${title}")`)).toBeVisible();
  }

  test('associate a repository with a project and list it', async ({ page }) => {
    await createProject(page, 'Repo E2E Project');

    await page.fill('.remote-input', 'git@github.com:acme/e2e-web.git');
    await page.fill('.desc-input', 'Frontend repository');
    await page.click('.repositories-section button:has-text("Add repository")');

    await expect(
      page.locator('.repository-item', { hasText: 'git@github.com:acme/e2e-web.git' })
    ).toBeVisible();
    await expect(
      page.locator('.repository-item', { hasText: 'Frontend repository' })
    ).toBeVisible();
  });

  test('associate multiple repositories (backend and frontend)', async ({ page }) => {
    await createProject(page, 'Repo E2E Multi');

    await page.fill('.remote-input', 'git@github.com:acme/e2e-multi-web.git');
    await page.fill('.desc-input', 'Frontend repository');
    await page.click('.repositories-section button:has-text("Add repository")');
    await expect(
      page.locator('.repository-item', { hasText: 'git@github.com:acme/e2e-multi-web.git' })
    ).toBeVisible();

    await page.fill('.remote-input', 'git@github.com:acme/e2e-multi-api.git');
    await page.fill('.desc-input', 'Backend repository');
    await page.click('.repositories-section button:has-text("Add repository")');
    await expect(
      page.locator('.repository-item', { hasText: 'git@github.com:acme/e2e-multi-api.git' })
    ).toBeVisible();

    await expect(page.locator('.repository-item')).toHaveCount(2);
  });

  test('find the project by repository remote url from the projects list', async ({ page }) => {
    await createProject(page, 'Repo E2E Lookup');

    await page.fill('.remote-input', 'git@github.com:acme/e2e-lookup-web.git');
    await page.fill('.desc-input', 'Frontend repository');
    await page.click('.repositories-section button:has-text("Add repository")');
    await expect(
      page.locator('.repository-item', { hasText: 'git@github.com:acme/e2e-lookup-web.git' })
    ).toBeVisible();

    await page.click('a.back-link');
    await page.waitForURL('/');

    await page.fill('.lookup-input', 'git@github.com:acme/e2e-lookup-web.git');
    await page.click('button:has-text("Find project")');
    await expect(page.locator('h2:has-text("Repo E2E Lookup")')).toBeVisible();
  });

  test('shows an error when no project matches the remote url', async ({ page }) => {
    await page.fill('.lookup-input', 'git@github.com:acme/unknown.git');
    await page.click('button:has-text("Find project")');
    await expect(page.locator('.lookup-error')).toHaveText(/No project found/);
  });

  test('remove a repository from a project', async ({ page }) => {
    await createProject(page, 'Repo E2E Remove');

    await page.fill('.remote-input', 'git@github.com:acme/e2e-remove-web.git');
    await page.fill('.desc-input', 'Frontend repository');
    await page.click('.repositories-section button:has-text("Add repository")');
    await expect(
      page.locator('.repository-item', { hasText: 'git@github.com:acme/e2e-remove-web.git' })
    ).toBeVisible();

    await page.evaluate(() => {
      window.confirm = () => true;
    });
    await page.click('.repositories-section button:has-text("Remove")');
    await expect(page.locator('.repository-item')).toHaveCount(0);
    await expect(page.locator('.repositories-section')).toContainText(
      'No repositories associated with this project'
    );
  });
});
