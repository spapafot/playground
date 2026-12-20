// Smoke steps for Classic metrics beyond browsing: Graph search, Add math, Add query, the Options
// and Source tabs, and a Lambda data source. cloudwatch.mjs runs them right after graphMetric,
// with the smoke metric graphed and its dimension set open on the Browse tab.

import { deleteRoleWithOwnPolicies } from './cloudwatch-smoke-roles.mjs';

/**
 * @typedef {object} ClassicMetricsContext
 * @property {import('playwright-core').Page} page
 * @property {string} suffix
 * @property {string} metricNamespace
 * @property {string} metricName
 * @property {(method: string, path: string, body?: unknown) => Promise<Response>} api
 * @property {(page: import('playwright-core').Page, select: RegExp | string, option: string) => Promise<void>} chooseSelectOption
 * @property {(page: import('playwright-core').Page, label: string) => Promise<void>} screenshot
 * @property {(message: string) => void} log
 */

/** The data source function answers an empty result; the step checks CloudWatch may call it. */
export function classicMetricsNames(suffix) {
  return { dataSourceFunction: `lc-cw-smoke-ds-${suffix}` };
}

let dataSourceRoleName = null;

async function waitForGraph(page) {
  await page.getByText('Loading chart').first().waitFor({ state: 'detached' });
}

/** @param {ClassicMetricsContext} context */
async function addSearchMathAndQuery(context) {
  const { page, metricNamespace, metricName } = context;
  context.log('Classic metrics: Graph search, Add math and a Metrics Insights query');
  await page.getByRole('button', { name: 'Graph search', exact: true }).click();
  await page.getByRole('tab', { name: 'Graphed metrics (2)' }).waitFor();
  await page.getByRole('button', { name: 'Add math', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Sum of all metrics: SUM' }).click();
  await page.getByRole('tab', { name: 'Graphed metrics (3)' }).waitFor();
  await page.getByRole('button', { name: 'Add query', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Metrics Insights query' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add Metrics Insights query' });
  await context.chooseSelectOption(dialog, /^Namespace/, metricNamespace);
  await context.chooseSelectOption(dialog, /^Metric name/, metricName);
  await dialog.getByRole('button', { name: 'Add query', exact: true }).click();
  await dialog.waitFor({ state: 'detached' });
  await page.getByRole('tab', { name: 'Graphed metrics (4)' }).waitFor();
  await page.getByText(`SELECT AVG(${metricName})`).first().waitFor();
  await waitForGraph(page);
  if ((await page.getByText('Some queries returned messages').count()) > 0) {
    throw new Error('A graphed query returned a message.');
  }
  await context.screenshot(page, 'classic-metrics-graphed');
}

/** @param {ClassicMetricsContext} context */
async function useOptionsAndSource(context) {
  const { page } = context;
  context.log('Classic metrics: Options and Source');
  await page.getByRole('tab', { name: 'Options', exact: true }).click();
  await page.getByRole('radio', { name: /^Stacked area/ }).check();
  // A form field's label can name its control instead of the control's own aria-label
  await page
    .getByRole('textbox', { name: /^(Left Y axis label|Label - optional)$/ })
    .first()
    .fill('Smoke axis');
  await page.getByText('Smoke axis').first().waitFor();
  await waitForGraph(page);
  await context.screenshot(page, 'classic-metrics-options');
  await page.getByRole('tab', { name: 'Source', exact: true }).click();
  // The code editor draws only the lines in view, so the source is read from the editor itself
  const editor = page.locator('.ace_editor').first();
  await editor.waitFor();
  const source = await editor.evaluate((element) => element.env.editor.getValue());
  if (JSON.parse(source).stacked !== true) {
    throw new Error('The source does not have the stacked area graph type.');
  }
  await page.getByRole('button', { name: 'Update graph', exact: true }).click();
  await page.getByRole('tab', { name: 'Graphed metrics (4)' }).waitFor();
  await context.screenshot(page, 'classic-metrics-source');
}

/** @param {ClassicMetricsContext} context */
async function graphDataSource(context) {
  const { page, api } = context;
  const { dataSourceFunction } = classicMetricsNames(context.suffix);
  context.log(`Classic metrics: query ${dataSourceFunction} as a Lambda data source`);
  const created = await api('POST', '/lambda/functions', {
    functionName: dataSourceFunction,
    runtime: 'nodejs22.x',
    executionRole: { type: 'create' },
  });
  if (!created.ok) throw new Error(`Creating ${dataSourceFunction} answered ${created.status}.`);
  const { function: detail } = await created.json();
  dataSourceRoleName = detail.role.split('/').pop();
  await page.getByRole('tab', { name: 'Multi source query', exact: true }).click();
  await page.getByRole('combobox', { name: /^Data source/ }).fill(dataSourceFunction);
  await page.getByRole('heading', { level: 1 }).click();
  await page.getByRole('button', { name: 'Add argument', exact: true }).click();
  await page.getByRole('textbox', { name: 'Value of argument 1' }).fill('orders');
  await page.getByRole('button', { name: 'Graph query', exact: true }).click();
  await page.getByRole('tab', { name: 'Graphed metrics (5)' }).waitFor();
  await page.getByText(`LAMBDA('${dataSourceFunction}', 'orders')`).first().waitFor();
  await waitForGraph(page);
  if ((await page.getByText('Access denied').count()) > 0) {
    throw new Error('CloudWatch was not allowed to invoke the data source function.');
  }
  await context.screenshot(page, 'classic-metrics-data-source');
}

/** @param {ClassicMetricsContext} context */
export async function useClassicMetrics(context) {
  await addSearchMathAndQuery(context);
  await useOptionsAndSource(context);
  await graphDataSource(context);
}

/**
 * Deletes the data source function, its log group, its role and the managed policy made with the
 * role, if they are still there.
 */
export async function cleanUpClassicMetrics(api, suffix) {
  const { dataSourceFunction } = classicMetricsNames(suffix);
  if (dataSourceRoleName === null) {
    const response = await api('GET', `/lambda/functions/${dataSourceFunction}`).catch(() => null);
    const body = response?.ok ? await response.json().catch(() => null) : null;
    dataSourceRoleName = body?.function?.role?.split('/').pop() ?? null;
  }
  await api('DELETE', `/lambda/functions/${dataSourceFunction}`).catch(() => {});
  await api(
    'DELETE',
    `/cloudwatch/log-groups/${encodeURIComponent(`/aws/lambda/${dataSourceFunction}`)}`,
  ).catch(() => {});
  if (dataSourceRoleName !== null) await deleteRoleWithOwnPolicies(api, dataSourceRoleName);
}
