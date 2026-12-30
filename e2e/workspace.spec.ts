import { expect, test } from '@playwright/test'

test('creates a workspace, shares an invitation, and accepts it as the invited account', async ({
  browser,
}) => {
  const suffix = crypto.randomUUID()
  const ownerEmail = `owner-${suffix}@example.test`
  const memberEmail = `member-${suffix}@example.test`
  const owner = await browser.newContext()
  const member = await browser.newContext()
  try {
    const ownerPage = await owner.newPage()
    await ownerPage.goto('/workspace/plans')
    await expect(ownerPage).toHaveURL('/')
    await expect(ownerPage.getByText(/No payment is collected/i)).toBeVisible()
    await ownerPage
      .getByRole('article')
      .filter({ hasText: '2-seat workspace' })
      .getByRole('button', { name: 'Create account' })
      .click()
    await expect(ownerPage).toHaveURL('/')
    await ownerPage.getByLabel('Your name').fill('Flow Owner')
    await ownerPage.getByLabel('Workspace name').fill('Portal acceptance')
    await ownerPage.getByLabel('Email').fill(ownerEmail)
    await ownerPage.getByLabel(/^Password/).fill('owner-password-2026')
    await ownerPage.getByRole('button', { name: 'Create workspace' }).click()
    await ownerPage
      .getByRole('article')
      .filter({ hasText: '2-seat workspace' })
      .getByRole('button', { name: 'Apply sample configuration' })
      .click()
    await expect(ownerPage).toHaveURL('/')
    await ownerPage.getByRole('button', { name: 'Team' }).click()
    await expect(
      ownerPage.getByRole('heading', { name: 'Portal acceptance' }),
    ).toBeVisible()
    await expect(ownerPage).toHaveURL('/')
    await ownerPage.getByLabel('Invite by email').fill(memberEmail)
    await ownerPage.getByRole('button', { name: 'Create invite link' }).click()
    const compose = ownerPage.getByRole('link', { name: 'Compose email' })
    const mailto = await compose.getAttribute('href')
    if (!mailto) throw new Error('Expected an invitation email link')
    const body = new URL(mailto).searchParams.get('body')
    const inviteUrl = body?.match(/https?:\/\/[^\s]+/)?.[0]
    if (!inviteUrl) throw new Error('Expected a shareable invitation URL')

    const memberPage = await member.newPage()
    await memberPage.goto(inviteUrl)
    await expect(memberPage).toHaveURL('/')
    await memberPage.getByRole('button', { name: 'Create an account' }).click()
    await memberPage.getByLabel('Your name').fill('Team Member')
    await memberPage.getByLabel('Workspace name').fill('Personal workspace')
    await memberPage.getByLabel('Email').fill(memberEmail)
    await memberPage.getByLabel(/^Password/).fill('member-password-2026')
    await memberPage.getByRole('button', { name: 'Create workspace' }).click()
    await expect(
      memberPage.getByRole('heading', { name: 'Portal acceptance' }),
    ).toBeVisible()
    await expect(
      memberPage.getByText('2 of 2 seats are assigned.'),
    ).toBeVisible()
    await expect(
      memberPage.getByText(ownerEmail, { exact: false }),
    ).toBeVisible()
    await expect(memberPage).toHaveURL('/')
  } finally {
    await owner.close().catch(() => undefined)
    await member.close().catch(() => undefined)
  }
})

test('opens a tenant support thread and posts a reply', async ({ page }) => {
  const suffix = crypto.randomUUID()
  await page.goto('/workspace/support')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Your name').fill('Support Owner')
  await page.getByLabel('Workspace name').fill('Support workspace')
  await page.getByLabel('Email').fill(`support-${suffix}@example.test`)
  await page.getByLabel(/^Password/).fill('support-password-2026')
  await page.getByRole('button', { name: 'Create workspace' }).click()
  await page.getByLabel('Subject').fill('Need help with ELK layout')
  await page
    .getByLabel('Details')
    .fill('The route bends are not preserved after import.')
  await page.getByRole('button', { name: 'Create request' }).click()
  await expect(
    page.getByRole('heading', { name: 'Need help with ELK layout' }),
  ).toBeVisible()
  await page
    .getByLabel('Reply')
    .fill('Attached a minimal graph in the workspace.')
  await page.getByRole('button', { name: 'Send reply' }).click()
  await expect(
    page.getByText('Attached a minimal graph in the workspace.'),
  ).toBeVisible()
  await expect(page).toHaveURL('/')
})

test('opens protected portal destinations through sign-in at the root URL', async ({
  page,
}) => {
  await page.goto('/workspace/support')
  await expect(
    page.getByRole('heading', { name: 'Welcome back' }),
  ).toBeVisible()
  await expect(page).toHaveURL('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Your name').fill('Route Tester')
  await page.getByLabel('Workspace name').fill('Route Test')
  await page
    .getByLabel('Email')
    .fill('route-' + crypto.randomUUID() + '@example.test')
  await page.getByLabel(/^Password/).fill('route-tester-password')
  await page.getByRole('button', { name: 'Create workspace' }).click()
  await expect(page.getByRole('heading', { name: 'New request' })).toBeVisible()
  await expect(page).toHaveURL('/')
  await page.goto('/workspace/sign-in?redirectTo=%2Fworkspace%2Faccount')
  await expect(
    page.getByRole('heading', { name: 'Profile and security' }),
  ).toBeVisible()
  await expect(page).toHaveURL('/')
  await page.goto('/workspace/sign-in?redirectTo=https%3A%2F%2Fexample.test')
  await expect(
    page.getByRole('heading', { name: 'Good to see you, Route Tester' }),
  ).toBeVisible()
  await page.getByRole('link', { name: 'Contact support' }).click()
  await expect(page.getByLabel('Request type')).toHaveValue('technical')
  await expect(page).toHaveURL('/')
})
