import { expect, type Browser, type Page } from '@playwright/test';

let n = 0;
export const uniqueEmail = (name: string) => `${name.toLowerCase()}-${Date.now()}-${(n += 1)}@e2e.test`;

/** Signs up a brand new user through the UI and waits for the workspaces page. */
export async function signUp(page: Page, name: string) {
  const email = uniqueEmail(name);
  await page.goto('/auth');
  await page.getByRole('button', { name: 'Sign up' }).click();
  await page.getByPlaceholder('Sumistha Roy').fill(name);
  await page.getByPlaceholder('you@example.com').fill(email);
  await page.getByPlaceholder('Min 6 characters').fill('secret123');
  await page.getByRole('button', { name: 'Create Account' }).click();
  await expect(page.getByRole('heading', { name: 'My Workspaces' })).toBeVisible();
  return { email, password: 'secret123' };
}

/** A separate browser profile, like a second person on another laptop. */
export async function newPerson(browser: Browser) {
  const context = await browser.newContext();
  return { context, page: await context.newPage() };
}

export async function createWorkspace(page: Page, name: string) {
  await page.getByRole('button', { name: 'New Workspace' }).click();
  await page.getByPlaceholder('e.g. College Friends').fill(name);
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('👋');
}

export async function addTask(page: Page, title: string) {
  await page.getByRole('button', { name: 'Add Task' }).first().click();
  await page.getByPlaceholder('What needs to be done?').fill(title);
  await page.getByRole('button', { name: 'Add Task' }).last().click();
  await expect(taskRow(page, title)).toBeVisible();
}

export const taskRow = (page: Page, title: string) => page.locator(`[data-testid="task-row"][data-task-title="${title}"]`);

export async function inviteCode(page: Page) {
  await page.getByRole('button', { name: 'Members' }).click();
  const code = (await page.getByTestId('invite-code').textContent())?.trim();
  expect(code).toMatch(/^[A-Z]+-[A-Z0-9]{4}$/);
  return code!;
}

export async function joinWorkspace(page: Page, code: string) {
  await page.getByRole('button', { name: 'Join with Code' }).click();
  await page.getByPlaceholder('COLG-7X92').fill(code);
  await page.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('👋');
}
