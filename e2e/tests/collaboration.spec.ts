import { test, expect } from '@playwright/test';
import { addTask, createWorkspace, inviteCode, joinWorkspace, newPerson, signUp, taskRow } from './helpers';

test('two friends see each other’s tasks live, but can only change their own', async ({ browser }) => {
  const asha = await newPerson(browser);
  const ravi = await newPerson(browser);

  await signUp(asha.page, 'Asha');
  await createWorkspace(asha.page, 'Flat Chores');
  const code = await inviteCode(asha.page);

  await signUp(ravi.page, 'Ravi');
  await joinWorkspace(ravi.page, code);

  // Asha adds a task: it appears on Ravi's screen without a reload.
  await addTask(asha.page, 'Buy groceries');
  const onRavi = taskRow(ravi.page, 'Buy groceries');
  await expect(onRavi).toBeVisible();

  // Ravi can see it but not tick it off.
  await expect(onRavi.getByRole('button', { name: /read-only/ })).toBeDisabled();

  // Ravi adds his own task; Asha sees it live.
  await addTask(ravi.page, 'Pay electricity bill');
  await expect(taskRow(asha.page, 'Pay electricity bill')).toBeVisible();

  // Asha completes her task; Ravi sees it struck through.
  await taskRow(asha.page, 'Buy groceries').getByRole('button', { name: /Mark "Buy groceries" as done/ }).click();
  await expect(onRavi).toHaveClass(/completed/);
  await expect(ravi.page.getByTestId('member-card').filter({ hasText: 'Asha' })).toContainText('100%');

  // Ravi deletes his task; it disappears for Asha.
  ravi.page.once('dialog', (d) => d.accept());
  await taskRow(ravi.page, 'Pay electricity bill').hover();
  await taskRow(ravi.page, 'Pay electricity bill').getByRole('button', { name: /Delete/ }).click();
  await expect(taskRow(asha.page, 'Pay electricity bill')).toHaveCount(0);

  await asha.context.close();
  await ravi.context.close();
});

test('a removed member is sent out of the workspace immediately', async ({ browser }) => {
  const owner = await newPerson(browser);
  const guest = await newPerson(browser);

  await signUp(owner.page, 'Owner');
  await createWorkspace(owner.page, 'Study Group');
  const code = await inviteCode(owner.page);

  await signUp(guest.page, 'Guest');
  await joinWorkspace(guest.page, code);

  // The member list on the owner's side updates live when the guest joins.
  const guestCard = owner.page.locator('.task-card', { hasText: 'Guest' });
  await expect(guestCard).toBeVisible();
  owner.page.once('dialog', (d) => d.accept());
  await guestCard.hover();
  await guestCard.getByRole('button', { name: /Remove/ }).click();

  await expect(guest.page.getByRole('heading', { name: 'My Workspaces' })).toBeVisible();
  await expect(guest.page.getByText('Study Group')).toHaveCount(0);

  await owner.context.close();
  await guest.context.close();
});
