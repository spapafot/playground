// Browser smoke test for the console's frame: the Services menu with its recently visited
// services and favorites, the search, the Region and account menus, the help panel, and narrow
// windows.
// Needs the API, the web dev server and the emulator running.
// Usage: node scripts/smoke/shell.mjs [screenshot directory]
//
// It only reads: nothing is created in the emulator. The lists of the Services menu live in the
// storage of the browser, which starts empty.
import { runSmoke } from './lib/smoke-run.mjs';

const PHONE_WIDTH = 390;
const TABLET_WIDTH = 768;

async function expectTitle(page, title) {
  await page
    .waitForFunction((expected) => globalThis.document.title === expected, title)
    .catch(async () => {
      throw new Error(`The title is "${await page.title()}" instead of "${title}"`);
    });
}

async function openServicesMenu(page) {
  await page.getByRole('button', { name: 'Services', exact: true }).click();
  return page.getByRole('navigation', { name: 'Services', exact: true });
}

async function checkServicesMenu({ page, log, openPage, screenshot }) {
  await openPage('/lambda/functions');
  await openPage('/sqs/queues');
  let menu = await openServicesMenu(page);
  const recentlyVisited = menu.getByRole('list', { name: 'Recently visited' });
  await recentlyVisited.getByRole('link', { name: /^Lambda/ }).waitFor();
  await screenshot('recently-visited');

  await menu.getByRole('button', { name: 'All services', exact: true }).click();
  await menu.getByRole('button', { name: 'Add "DynamoDB" to favorites' }).click();
  await page.reload();
  menu = await openServicesMenu(page);
  await menu.getByRole('button', { name: 'Favorites', exact: true }).click();
  await screenshot('favorites');
  await menu
    .getByRole('list', { name: 'Favorites' })
    .getByRole('link', { name: /^DynamoDB/ })
    .click();
  await expectTitle(page, 'Dashboard | DynamoDB | us-east-1');

  menu = await openServicesMenu(page);
  await menu.getByRole('button', { name: 'Favorites', exact: true }).click();
  await menu.getByRole('button', { name: 'Remove "DynamoDB" from favorites' }).click();
  await menu.getByText(/^No favorites/).waitFor();
  await page.keyboard.press('Escape');
  log('The Services menu lists visited services and keeps favorites');
}

async function checkSearch({ page, log, screenshot, expectText }) {
  const search = page.getByRole('combobox', { name: 'Search services and features' });
  await search.fill('subscription');
  await page.getByText('SNS feature').waitFor();
  await screenshot('search-results');
  await page.getByRole('option', { name: /^Subscriptions/ }).click();
  await expectTitle(page, 'Subscriptions | Simple Notification Service | us-east-1');

  await search.fill('Virtual Private Cloud');
  await page.getByRole('option', { name: /^VPC/ }).first().waitFor();

  await search.fill('no such service');
  await expectText('No matching services or features');
  await search.fill('');
  await page.keyboard.press('Escape');
  log('The search finds services and their pages');
}

async function checkGlobalService({ page, log, openPage, screenshot, expectText }) {
  await openPage('/iam/roles');
  await expectTitle(page, 'Roles | IAM | Global');
  await page.getByRole('button', { name: 'Regions (Global)' }).click();
  await expectText(/IAM is a global service/);
  await screenshot('global-service');
  await page.keyboard.press('Escape');
  log('IAM pages show Global instead of the Region');
}

async function checkAccountMenu({ page, log, expectText }) {
  await page.getByRole('button', { name: 'Account 000000000000' }).click();
  await expectText('0000-0000-0000');
  await page.keyboard.press('Escape');
  log('The account menu shows the account');
}

async function checkHelpPanel({ page, log, openPage, screenshot }) {
  await openPage('/sqs/queues/create');
  await page.getByRole('button', { name: 'Open help panel' }).click();
  const helpPanel = page.getByRole('complementary', { name: 'Help panel' });
  await helpPanel.getByRole('heading', { name: 'Amazon SQS' }).waitFor();
  await screenshot('help-panel');
  log('The help panel opens');
}

async function expectToFit(page, width, path) {
  await page.waitForFunction((fits) => globalThis.innerWidth === fits, width);
  const pageWidth = await page.evaluate(() => globalThis.document.documentElement.scrollWidth);
  if (pageWidth > width) {
    throw new Error(`${path} is ${pageWidth}px wide in a window of ${width}px`);
  }
}

async function checkNarrowWindows({ page, log, openPage, screenshot }) {
  const { height } = page.viewportSize();
  const navigationToggle = page.getByRole('button', { name: 'Open service navigation' });
  await page.setViewportSize({ width: PHONE_WIDTH, height });
  for (const path of ['/', '/s3/buckets', '/iam/roles', '/rds/databases', '/sns/subscriptions']) {
    await openPage(path);
    await page.locator('h1:visible').first().waitFor();
    await expectToFit(page, PHONE_WIDTH, path);
    if ((await navigationToggle.getAttribute('aria-expanded')) !== 'false') {
      throw new Error(`${path} opens with the side navigation over the page`);
    }
  }
  await navigationToggle.click();
  await screenshot('phone-navigation');
  await page.getByRole('link', { name: 'Topics', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: /^Topics/ }).waitFor();
  await page.getByRole('button', { name: 'Close service navigation' }).waitFor({ state: 'hidden' });

  await page.setViewportSize({ width: TABLET_WIDTH, height });
  await expectToFit(page, TABLET_WIDTH, '/sns/topics');
  await page.getByRole('button', { name: 'Close service navigation' }).waitFor();
  await screenshot('tablet');
  log('The top bar fits narrow windows, and the side navigation opens over a phone page on demand');
}

await runSmoke({
  name: 'shell',
  warmUpPaths: ['/', '/lambda/functions', '/sqs/queues', '/dynamodb/tables', '/iam/roles'],
  walk: async (context) => {
    await checkServicesMenu(context);
    await checkSearch(context);
    await checkGlobalService(context);
    await checkAccountMenu(context);
    await checkHelpPanel(context);
    await checkNarrowWindows(context);
  },
  cleanUp: async () => {},
});
