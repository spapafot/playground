// Smoke steps for Log Analytics extras: lookup tables, Undo and Redo, a Top N tab and the log
// group name prefix filter.
// cloudwatch.mjs runs them on its smoke log group, after the other Log Analytics steps. The
// group holds a JSON event with level ERROR and code 42.

/**
 * @typedef {object} InsightsSmokeContext
 * @property {import('playwright-core').Page} page
 * @property {string} baseUrl
 * @property {string} logGroupName
 * @property {string} suffix
 * @property {(page: import('playwright-core').Page, url: string, ready: import('playwright-core').Locator) => Promise<void>} openPage
 * @property {(page: import('playwright-core').Page, text: string) => Promise<void>} expectFlash
 * @property {(page: import('playwright-core').Page, label: string) => Promise<void>} screenshot
 * @property {(message: string) => void} log
 * @property {(message: string) => void} recordProblem
 */

const STEP_TIMEOUT_MS = 30_000;

/** Lookup table names take letters, numbers and underscores only. */
export function lookupTableName(suffix) {
  return `lc_cw_smoke_codes_${suffix.replaceAll('-', '_')}`;
}

/** The code editor draws only its visible lines, so its value comes from ace itself. */
async function editorValue(page) {
  // Only the first query tab has an editor while these steps run
  return page
    .locator('.ace_editor')
    .first()
    .evaluate((element) => element.env.editor.getValue());
}

/** @param {InsightsSmokeContext} context */
async function useLookupTable(context) {
  const { page, suffix } = context;
  const tableName = lookupTableName(suffix);
  context.log('Log Analytics: create a lookup table, view it and join it in a query');
  await page.getByRole('button', { name: 'Lookup tables' }).click();
  const list = page.getByRole('dialog', { name: 'Lookup tables' });
  await list.getByRole('button', { name: 'Create lookup table' }).click();
  const form = page.getByRole('dialog', { name: 'Create lookup table' });
  await form.getByLabel('Table name').fill(tableName);
  await form.getByLabel(/Description/).fill('Smoke error codes');
  await form.getByLabel('CSV content').fill('code,meaning\n42,Smoke failure code\n7,Other\n');
  await context.screenshot(page, 'logs-insights-lookup-create');
  await form.getByRole('button', { name: 'Create lookup table' }).click();
  await context.expectFlash(page, `Lookup table ${tableName} was created.`);
  const view = page.getByRole('dialog', { name: tableName });
  await view.getByText('Records (2)').waitFor();
  await view.getByRole('cell', { name: 'Smoke failure code' }).waitFor();
  await context.screenshot(page, 'logs-insights-lookup-view');
  await view.getByRole('button', { name: 'Close', exact: true }).click();

  await list.getByRole('radio', { name: tableName }).check();
  await list.getByRole('button', { name: 'Add to query' }).click();
  await list.waitFor({ state: 'hidden' });
  const query = await editorValue(page);
  if (!query.includes(`| lookup ${tableName} code OUTPUT meaning`)) {
    context.recordProblem(`Add to query left the query as: ${query}`);
  }
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await page
    .getByRole('table', { name: 'Query results' })
    .getByText('Smoke failure code')
    .first()
    .waitFor({ timeout: STEP_TIMEOUT_MS });
  await context.screenshot(page, 'logs-insights-lookup-joined');

  context.log('Log Analytics: Undo takes the lookup command back, Redo restores it');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  if ((await editorValue(page)).includes('| lookup')) {
    context.recordProblem('Undo did not take back the lookup command');
  }
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  if (!(await editorValue(page)).includes('| lookup')) {
    context.recordProblem('Redo did not restore the lookup command');
  }
}

/** @param {InsightsSmokeContext} context */
async function deleteLookupTable(context) {
  const { page, suffix } = context;
  const tableName = lookupTableName(suffix);
  context.log('Log Analytics: delete the lookup table');
  await page.getByRole('button', { name: 'Lookup tables' }).click();
  const list = page.getByRole('dialog', { name: 'Lookup tables' });
  await list.getByRole('radio', { name: tableName }).check();
  await list.getByRole('button', { name: 'Delete', exact: true }).click();
  const confirm = page.getByRole('dialog', { name: 'Delete lookup table' });
  await confirm.getByRole('textbox').fill('delete');
  await confirm.getByRole('button', { name: 'Delete', exact: true }).click();
  await context.expectFlash(page, `Lookup table ${tableName} was deleted.`);
  await page
    .getByRole('dialog', { name: 'Lookup tables' })
    .getByRole('button', { name: 'Close', exact: true })
    .click();
}

/** @param {InsightsSmokeContext} context */
async function runTopNTab(context) {
  const { page } = context;
  context.log('Log Analytics: rank the log streams in a Top N tab');
  await page.getByRole('button', { name: 'New tab' }).click();
  await page.getByRole('menuitem', { name: 'Top N' }).click();
  const panel = page.getByRole('tabpanel', { name: /^Top N/ });
  await panel.getByLabel('Contributor field').waitFor();
  await panel.getByRole('button', { name: 'Run', exact: true }).click();
  await panel
    .getByRole('tab', { name: 'Visualization', selected: true })
    .waitFor({ timeout: STEP_TIMEOUT_MS });
  await context.screenshot(page, 'logs-insights-top-n');
}

/**
 * Scopes a query by the smoke group's name as a prefix, from "All log groups".
 * @param {InsightsSmokeContext} context
 */
async function scopeByNamePrefix(context) {
  const { page, baseUrl, logGroupName } = context;
  context.log('Log Analytics: scope a query with a log group name prefix');
  await context.openPage(
    page,
    `${baseUrl}/cloudwatch/logs-insights`,
    page.getByText('Welcome to Log Analytics'),
  );
  await page.getByRole('button', { name: 'Add filter', exact: true }).click();
  await page.getByRole('menuitem', { name: /^Log group name prefix/ }).click();
  await page.getByRole('textbox', { name: 'Log group name prefix' }).fill(logGroupName);
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await page
    .getByText(/^Showing [1-9]\d* of \d+ records? matched/)
    .waitFor({ timeout: STEP_TIMEOUT_MS });
  await context.screenshot(page, 'logs-insights-name-prefix');
}

/** @param {InsightsSmokeContext} context */
export async function useLogAnalyticsExtras(context) {
  const { page, baseUrl, logGroupName } = context;
  await context.openPage(
    page,
    `${baseUrl}/cloudwatch/logs-insights?logGroup=${encodeURIComponent(logGroupName)}`,
    page.getByText('Welcome to Log Analytics'),
  );
  await useLookupTable(context);
  await deleteLookupTable(context);
  await runTopNTab(context);
  await scopeByNamePrefix(context);
}

/** Deletes the lookup table when a failed run left it behind. */
export async function cleanUpLogAnalyticsExtras(api, suffix) {
  await api(
    'DELETE',
    `/cloudwatch/logs/lookup-tables/${encodeURIComponent(lookupTableName(suffix))}`,
  ).catch(() => {});
}
