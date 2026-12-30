// Smoke steps for the log group settings: metric filters, data protection, field indexes,
// transformer, anomaly detection, Contributor Insights, Log Anomalies and the list's extras.
// cloudwatch.mjs runs them on its smoke log group, after the log events steps.

/**
 * @typedef {object} SmokeContext
 * @property {import('playwright-core').Page} page
 * @property {string} baseUrl
 * @property {string} logGroupName
 * @property {string} suffix
 * @property {string} errorMessage A JSON log event message whose level is ERROR.
 * @property {(name: string) => string} groupPath
 * @property {(page: import('playwright-core').Page, url: string, ready: import('playwright-core').Locator) => Promise<void>} openPage
 * @property {(page: import('playwright-core').Page, text: string) => Promise<void>} expectFlash
 * @property {(page: import('playwright-core').Page, label: string) => Promise<void>} screenshot
 * @property {(page: import('playwright-core').Page, select: RegExp | string, option: string) => Promise<void>} chooseSelectOption
 * @property {(message: string) => void} log
 */

export function logSettingsNames(suffix) {
  return {
    metricFilterName: `smoke-errors-${suffix}`,
    detectorName: `lc-cw-smoke-detector-${suffix}`,
    ruleName: `lc-cw-smoke-rule-${suffix}`,
  };
}

async function confirmTypedDelete(page) {
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
}

/** @param {SmokeContext} context */
async function createMetricFilter(context, names) {
  const { page, baseUrl, logGroupName, groupPath } = context;
  context.log('Create metric filter');
  await context.openPage(
    page,
    `${baseUrl}${groupPath(logGroupName)}?tab=metric-filters`,
    page.getByRole('heading', { level: 1, name: logGroupName }),
  );
  await page.getByRole('button', { name: 'Create metric filter' }).first().click();
  const pattern = page.getByRole('textbox', { name: 'Filter pattern' });
  await pattern.fill('{ $.level = "ERROR" }');
  await page.getByRole('textbox', { name: 'Log event messages' }).fill(context.errorMessage);
  await page.getByRole('button', { name: 'Test pattern' }).click();
  await page.getByText('Results (1 of 1 matched)').waitFor();
  await context.screenshot(page, 'metric-filter-pattern');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('textbox', { name: 'Filter name' }).fill(names.metricFilterName);
  await page.getByRole('textbox', { name: 'Metric namespace' }).fill('Playground/lc-cw-smoke');
  await page.getByRole('textbox', { name: 'Metric name', exact: true }).fill('SmokeErrors');
  await page.getByRole('textbox', { name: 'Metric value' }).fill('1');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByText('Step 2: Assign metric').waitFor();
  await context.screenshot(page, 'metric-filter-review');
  await page.getByRole('button', { name: 'Create metric filter' }).click();
  await context.expectFlash(page, `Metric filter ${names.metricFilterName} was created.`);
  await page.getByRole('tabpanel').getByText(names.metricFilterName).waitFor();

  context.log('Create alarm from the metric filter');
  await page.getByRole('radio', { name: new RegExp(names.metricFilterName) }).check();
  await page.getByRole('button', { name: 'Create alarm', exact: true }).click();
  await page.waitForURL(/\/cloudwatch\/alarms\/create\?/);
  await page.getByText('Use a value as a threshold').waitFor();
  await page.getByText('SmokeErrors', { exact: true }).first().waitFor();
  await context.screenshot(page, 'metric-filter-create-alarm');
  await context.openPage(
    page,
    `${baseUrl}${groupPath(logGroupName)}`,
    page.getByRole('heading', { level: 1, name: logGroupName }),
  );
}

/** @param {SmokeContext} context */
async function addPolicies(context) {
  const { page, logGroupName } = context;
  context.log('Data protection, field indexes and transformer');
  await page.getByRole('tab', { name: 'Data protection' }).click();
  await page.getByRole('button', { name: 'Create data protection policy' }).click();
  let dialog = page.getByRole('dialog');
  await dialog.getByText('Choose data identifiers').click();
  await page.getByRole('option', { name: 'Email address' }).click();
  await dialog.getByRole('button', { name: 'Activate data protection' }).click();
  await context.expectFlash(page, `The data protection policy of ${logGroupName} was saved.`);
  await context.screenshot(page, 'data-protection-tab');

  await page.getByRole('tab', { name: 'Field indexes' }).click();
  await page.getByRole('button', { name: 'Create field index policy' }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Field 1' }).fill('requestId');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await context.expectFlash(page, `The field index policy of ${logGroupName} was saved.`);

  await page.getByRole('tab', { name: 'Transformer' }).click();
  await page.getByRole('button', { name: 'Create transformer' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await context.expectFlash(page, `The transformer of ${logGroupName} was saved.`);
  await page.getByRole('tabpanel').getByText('parseJSON').waitFor();
  await page.getByRole('tabpanel').getByRole('button', { name: 'Edit', exact: true }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Add processor' }).click();
  await dialog.getByRole('textbox', { name: 'Key 1 of processor 2' }).fill('env');
  await dialog.getByRole('textbox', { name: 'Value 1 of processor 2' }).fill('smoke');
  await context.screenshot(page, 'transformer-form');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await context.expectFlash(page, `The transformer of ${logGroupName} was saved.`);
  await page.getByRole('tabpanel').getByText('addKeys').waitFor();
}

/** @param {SmokeContext} context */
async function changeIngestionSettings(context) {
  const { page, logGroupName } = context;
  context.log('Bearer token authentication and syslog ingestion');
  await page.getByRole('button', { name: 'Actions', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Edit bearer token authentication' }).click();
  let dialog = page.getByRole('dialog');
  await dialog.getByRole('checkbox', { name: /Bearer token authentication/ }).check();
  await context.screenshot(page, 'bearer-token-authentication');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await context.expectFlash(
    page,
    `Bearer token authentication turned on for log group ${logGroupName}.`,
  );
  await page.getByRole('button', { name: 'Actions', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Manage syslog ingestion' }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByText('Syslog ingestion is off for this log group.').waitFor();
  await context.screenshot(page, 'syslog-ingestion');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
}

/** @param {SmokeContext} context */
async function checkSubscriptionArn(context) {
  const { page } = context;
  context.log('Subscription filter ARN check');
  await page.getByRole('tab', { name: 'Subscription filters' }).click();
  await page.getByRole('tabpanel').getByRole('button', { name: 'Create' }).first().click();
  await page.getByRole('menuitem', { name: 'Create Kinesis subscription filter' }).click();
  const dialog = page.getByRole('dialog');
  await dialog
    .getByRole('combobox', { name: 'Kinesis data stream ARN' })
    .fill('arn:aws:kinesis:us-east-1:000000000000:orders');
  await dialog.getByRole('textbox', { name: 'Subscription filter name' }).fill('lc-cw-smoke-ship');
  await dialog.getByRole('button', { name: 'Start streaming' }).click();
  await dialog.getByText(/Enter a Kinesis data stream ARN such as/).waitFor();
  await context.screenshot(page, 'subscription-filter-arn-check');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
}

/** @param {SmokeContext} context */
async function addDetectorAndRule(context, names) {
  const { page } = context;
  context.log('Anomaly detector and Contributor Insights rule');
  await page.getByRole('tab', { name: 'Anomaly detection' }).click();
  await page.getByRole('button', { name: 'Create anomaly detector' }).first().click();
  let dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Detector name' }).fill(names.detectorName);
  await dialog.getByRole('button', { name: 'Create anomaly detector' }).click();
  await context.expectFlash(page, `Anomaly detector ${names.detectorName} was created.`);

  await page.getByRole('tab', { name: 'Contributor Insights' }).click();
  await page.getByRole('button', { name: 'Create rule' }).first().click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Rule name' }).fill(names.ruleName);
  await dialog.getByRole('textbox', { name: 'Key 1' }).fill('$.level');
  await dialog.getByRole('button', { name: 'Create rule' }).click();
  await context.expectFlash(page, `Contributor Insights rule ${names.ruleName} was created.`);
  await page.getByRole('radio', { name: new RegExp(names.ruleName) }).check();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Add key' }).click();
  await dialog.getByRole('textbox', { name: 'Key 2' }).fill('$.requestId');
  await context.screenshot(page, 'contributor-insights-edit');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await context.expectFlash(page, `Contributor Insights rule ${names.ruleName} was saved.`);
  await page.getByRole('tabpanel').getByText('$.level, $.requestId').waitFor();
  await page.getByRole('button', { name: 'View contributors' }).click();
  await page.getByRole('heading', { name: `Top contributors of ${names.ruleName}` }).waitFor();
  await context.screenshot(page, 'contributor-insights-report');
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmTypedDelete(page);
  await context.expectFlash(page, `Contributor Insights rule ${names.ruleName} was deleted.`);
}

/** @param {SmokeContext} context */
async function useLogAnomaliesAndList(context, names) {
  const { page, baseUrl, logGroupName } = context;
  context.log('Log Anomalies');
  await context.openPage(
    page,
    `${baseUrl}/cloudwatch/log-anomalies`,
    page.getByRole('heading', { level: 1, name: 'Log Anomalies' }),
  );
  await page.getByText('No anomalies').waitFor();
  await page.getByRole('radio', { name: new RegExp(names.detectorName) }).check();
  await context.screenshot(page, 'log-anomalies');
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmTypedDelete(page);
  await context.expectFlash(page, `Anomaly detector ${names.detectorName} was deleted.`);

  context.log('Log groups list: settings columns, Filters and Summary');
  await context.openPage(
    page,
    `${baseUrl}/cloudwatch/log-groups`,
    page.getByRole('heading', { level: 1, name: /Log groups/ }),
  );
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  await context.chooseSelectOption(page, /Data protection filter/, 'On');
  await page.getByRole('link', { name: logGroupName, exact: true }).waitFor();
  await context.screenshot(page, 'log-groups-filtered');
  await page.getByRole('tab', { name: 'Summary' }).click();
  await page.getByText('Data protection on').waitFor();
  await page.getByRole('tab', { name: 'Data sources - new' }).click();
  await page.getByRole('tabpanel').getByText('Log groups').first().waitFor();
}

/** @param {SmokeContext} context */
export async function useLogGroupSettings(context) {
  const names = logSettingsNames(context.suffix);
  await createMetricFilter(context, names);
  await changeIngestionSettings(context);
  await addPolicies(context);
  await checkSubscriptionArn(context);
  await addDetectorAndRule(context, names);
  await useLogAnomaliesAndList(context, names);
  // Back on the log group page with its Log streams tab, where the next steps start
  await context.openPage(
    context.page,
    `${context.baseUrl}${context.groupPath(context.logGroupName)}`,
    context.page.getByRole('heading', { level: 1, name: context.logGroupName }),
  );
}

/** Removes what deleting the log group leaves behind, after a failed run. */
export async function cleanUpLogGroupSettings(api, suffix) {
  const names = logSettingsNames(suffix);
  await api(
    'DELETE',
    `/cloudwatch/contributor-insights-rules/${encodeURIComponent(names.ruleName)}`,
  ).catch(() => {});
  const response = await api('GET', '/cloudwatch/anomaly-detectors').catch(() => null);
  const body = response ? await response.json().catch(() => null) : null;
  for (const detector of body?.anomalyDetectors ?? []) {
    if (detector.name === names.detectorName) {
      await api(
        'DELETE',
        `/cloudwatch/anomaly-detectors/${encodeURIComponent(detector.arn)}`,
      ).catch(() => {});
    }
  }
}
