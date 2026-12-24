import { test, expect } from '@playwright/test';
import { signUp } from './helpers';

test.describe('sessions', () => {
  test('stays signed in after a reload using the refresh cookie', async ({ page }) => {
    await signUp(page, 'Riya');

    // The access token lives only in memory; the session survives through the httpOnly cookie.
    expect(await page.evaluate(() => localStorage.getItem('token'))).toBeNull();
    const cookies = await page.context().cookies();
    const refresh = cookies.find((c) => c.name === 'tb_refresh');
    expect(refresh?.httpOnly).toBe(true);

    await page.reload();
    await expect(page.getByRole('heading', { name: 'My Workspaces' })).toBeVisible();
  });

  test('signing out ends the session', async ({ page }) => {
    await signUp(page, 'Kabir');
    await page.getByTitle('Sign out').click();
    await expect(page.getByRole('heading', { name: 'Sign in to your account' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Sign in to your account' })).toBeVisible();
  });

  test('signs back in with the same account', async ({ page }) => {
    const { email, password } = await signUp(page, 'Meera');
    await page.getByTitle('Sign out').click();
    await page.getByPlaceholder('you@example.com').fill(email.toUpperCase());
    await page.getByPlaceholder('••••••••').fill(password);
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect(page.getByRole('heading', { name: 'My Workspaces' })).toBeVisible();
  });

  test('shows an error for a wrong password', async ({ page }) => {
    const { email } = await signUp(page, 'Dev');
    await page.getByTitle('Sign out').click();
    await page.getByPlaceholder('you@example.com').fill(email);
    await page.getByPlaceholder('••••••••').fill('wrong-password');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect(page.getByText('Invalid credentials')).toBeVisible();
  });
});
