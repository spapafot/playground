// Smoke steps for the Metrics pages beyond Classic metrics: Query Studio, Explorer and metric
// streams. cloudwatch.mjs runs them after it has put the smoke metric's data.

/**
 * @typedef {object} MetricPagesContext
 * @property {import('playwright-core').Page} page
 * @property {string} baseUrl
 * @property {string} suffix
 * @property {string} metricNamespace
 * @property {string} metricName
 * @property {string} dimensionName
 * @property {(page: import('playwright-core').Page, url: string, ready: import('playwright-core').Locator) => Promise<void>} openPage
 * @property {(page: import('playwright-core').Page, text: string) => Promise<void>} expectFlash
 * @property {(page: import('playwright-core').Page, label: string) => Promise<void>} screenshot
 * @property {(page: import('playwright-core').Page, select: RegExp | string, option: string) => Promise<void>} chooseSelectOption
 * @property {(message: string) => void} log
 */

// The emulator's fixed account; the Firehose stream does not need to exist
const ACCOUNT_ID = '000000000000';

export function metricPagesNames(suffix) {
  return {
    savedQueryPath: `lc-cw-smoke/metrics-${suffix}`,
    streamName: `lc-cw-smoke-stream-${suffix}`,
    streamRoleName: `lc-cw-smoke-ms-${suffix}`,
    firehoseArn: `arn:aws:firehose:us-east-1:${ACCOUNT_ID}:deliverystream/lc-cw-smoke-${suffix}`,
  };
}

async function confirmTypedDelete(page) {
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
}

/** Clicking the page title closes an autosuggest's list without clearing what was typed. */
async function closeSuggestions(page) {
  await page.getByRole('heading', { level: 1 }).click();
}

async function waitForGraphs(page) {
  await page.getByText('Loading chart').first().waitFor({ state: 'detached' });
}

/** @param {MetricPagesContext} context */
async function useQueryStudio(context, names) {
  const { page, baseUrl, metricNamespace, metricName, dimensionName } = context;
  context.log('Query Studio: build, run and save a Metrics Insights query');
  await context.openPage(
    page,
    `${baseUrl}/cloudwatch/metrics/query-studio`,
    page.getByRole('heading', { level: 1, name: 'Query Studio' }),
  );
  await context.chooseSelectOption(page, /^Namespace/, metricNamespace);
  await context.chooseSelectOption(page, /^Metric name/, metricName);
  await page.getByRole('button', { name: /^Group by/ }).click();
  await page.getByRole('option', { name: dimensionName, exact: true }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  const results = page.getByRole('table', { name: /Results/ });
  await results.getByText(`${metricName} smoke`).waitFor();
  await waitForGraphs(page);
  await context.screenshot(page, 'query-studio-results');

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Query name' }).fill(names.savedQueryPath);
  await dialog.getByRole('button', { name: 'Save query' }).click();
  await context.expectFlash(page, `Query ${names.savedQueryPath} was saved.`);
  await page.getByText(`Saved query: ${names.savedQueryPath}`).waitFor();
  await page.getByRole('button', { name: 'Editor', exact: true }).click();
  await page.locator('.ace_editor').first().waitFor();
  await context.screenshot(page, 'query-studio-saved');

  await page.getByRole('radio', { name: `Select ${names.savedQueryPath}` }).check();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmTypedDelete(page);
  await context.expectFlash(page, `Saved query ${names.savedQueryPath} was deleted.`);
}

/** @param {MetricPagesContext} context */
async function useExplorer(context) {
  const { page, baseUrl, metricNamespace, metricName, dimensionName } = context;
  context.log('Explorer: graph the smoke metric split by its dimension');
  await context.openPage(
    page,
    `${baseUrl}/cloudwatch/metrics/explorer`,
    page.getByRole('heading', { level: 1, name: 'Explorer' }),
  );
  await context.chooseSelectOption(page, /^Namespace/, metricNamespace);
  await context.chooseSelectOption(page, /^Metric name/, metricName);
  await context.chooseSelectOption(page, /^Statistic/, 'Maximum');
  await context.chooseSelectOption(page, /^Split by/, dimensionName);
  await page.getByText(`${dimensionName}: smoke`).waitFor();
  await waitForGraphs(page);
  if ((await page.getByText('No data available.').count()) > 0) {
    throw new Error('The Explorer graph shows "No data available."');
  }
  await context.screenshot(page, 'metrics-explorer');
}

/** @param {MetricPagesContext} context */
async function createMetricStream(context, names) {
  const { page, baseUrl, metricNamespace } = context;
  context.log('Metric streams: create a stream with a new role');
  await context.openPage(
    page,
    `${baseUrl}/cloudwatch/metric-streams`,
    page.getByRole('heading', { name: /^Metric streams/ }),
  );
  await context.screenshot(page, 'metric-streams-list');
  await page.getByRole('button', { name: 'Create metric stream' }).first().click();
  await page.waitForURL('**/cloudwatch/metric-streams/create');
  await page.getByRole('radio', { name: /Include namespaces/ }).check();
  await page.getByRole('button', { name: 'Add namespace' }).click();
  await page.getByRole('combobox', { name: 'Namespace' }).fill(metricNamespace);
  await closeSuggestions(page);
  await page.getByRole('button', { name: 'Add additional statistics' }).click();
  await page.getByRole('combobox', { name: 'Namespace' }).nth(1).fill(metricNamespace);
  await closeSuggestions(page);
  await page.getByRole('textbox', { name: 'Metric name', exact: true }).fill(context.metricName);
  await page.getByRole('textbox', { name: 'Statistics', exact: true }).fill('p99, p50');
  await page.getByRole('combobox', { name: 'Firehose stream ARN' }).fill(names.firehoseArn);
  await closeSuggestions(page);
  await page.getByRole('textbox', { name: 'Service role name' }).fill(names.streamRoleName);
  await page.getByRole('textbox', { name: 'Metric stream name' }).fill(names.streamName);
  await context.screenshot(page, 'create-metric-stream');
  await page.getByRole('button', { name: 'Create metric stream' }).click();
  await page.waitForURL(`**/cloudwatch/metric-streams/${names.streamName}`);
  await context.expectFlash(page, `Metric stream ${names.streamName} was created.`);
  await page.getByRole('heading', { level: 1, name: names.streamName }).waitFor();
  await page.getByText(`role/${names.streamRoleName}`).waitFor();
  await context.screenshot(page, 'metric-stream-detail');
}

/** @param {MetricPagesContext} context */
async function changeMetricStream(context, names) {
  const { page } = context;
  context.log('Metric streams: stop, edit and delete the stream');
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await context.expectFlash(page, `Metric stream ${names.streamName} was stopped.`);
  await page.getByText('Stopped', { exact: true }).first().waitFor();

  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.waitForURL(`**/cloudwatch/metric-streams/${names.streamName}/edit`);
  await context.chooseSelectOption(page, /^Output format/, 'OpenTelemetry 1.0');
  await context.screenshot(page, 'edit-metric-stream');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.waitForURL(`**/cloudwatch/metric-streams/${names.streamName}`);
  await context.expectFlash(page, `Metric stream ${names.streamName} was updated.`);
  await page.getByText('OpenTelemetry 1.0', { exact: true }).waitFor();

  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmTypedDelete(page);
  await page.waitForURL('**/cloudwatch/metric-streams');
  await context.expectFlash(page, `Metric stream ${names.streamName} was deleted.`);
}

/** @param {MetricPagesContext} context */
export async function useMetricPages(context) {
  const names = metricPagesNames(context.suffix);
  await useQueryStudio(context, names);
  await useExplorer(context);
  await createMetricStream(context, names);
  await changeMetricStream(context, names);
}

/** Removes what a failed run left: the saved query, the stream and the stream's role. */
export async function cleanUpMetricPages(api, suffix) {
  const names = metricPagesNames(suffix);
  const response = await api('GET', '/cloudwatch/metric-queries').catch(() => null);
  const body = response ? await response.json().catch(() => null) : null;
  for (const query of body?.queries ?? []) {
    if (query.path === names.savedQueryPath) {
      await api('DELETE', `/cloudwatch/metric-queries/${encodeURIComponent(query.id)}`).catch(
        () => {},
      );
    }
  }
  await api('DELETE', `/cloudwatch/metric-streams/${encodeURIComponent(names.streamName)}`).catch(
    () => {},
  );
  await api('DELETE', `/iam/roles/${encodeURIComponent(names.streamRoleName)}`).catch(() => {});
}
