// Smoke steps for the side nav's Favorites and recents, Ingestion (telemetry config, enablement
// rules, pipelines) and Setup (resource tags for telemetry, OTel enrichment).

/**
 * @typedef {object} IngestionContext
 * @property {import('playwright-core').Page} page
 * @property {string} baseUrl
 * @property {string} suffix
 * @property {(method: string, apiPath: string, body?: unknown) => Promise<Response>} api
 * @property {(page: import('playwright-core').Page, url: string, ready: import('playwright-core').Locator) => Promise<void>} openPage
 * @property {(page: import('playwright-core').Page, text: string) => Promise<void>} expectFlash
 * @property {(page: import('playwright-core').Page, label: string) => Promise<void>} screenshot
 * @property {(message: string) => void} log
 */

// Pipeline names: 3 to 28 lowercase letters, numbers and hyphens
const MAX_PIPELINE_NAME_LENGTH = 28;

export function ingestionNames(suffix) {
  return {
    dashboardName: `lc-cw-smoke-recent-${suffix}`,
    ruleName: `lc-cw-smoke-rule-${suffix}`,
    pipelineName: `lc-cw-in-${suffix}`.toLowerCase().slice(0, MAX_PIPELINE_NAME_LENGTH),
  };
}

function sideNavigation(page) {
  return page.getByRole('navigation', { name: 'Service navigation' });
}

async function confirmTypedDelete(page) {
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
}

/** Selects whose options carry a description have names that only start with the label. */
async function chooseOption(page, selectLabel, optionLabel) {
  await page.getByRole('button', { name: selectLabel }).click();
  await page
    .getByRole('option', { name: new RegExp(`^${optionLabel}`) })
    .first()
    .click();
}

/** @param {IngestionContext} context */
async function useFavoritesAndRecents(context, names) {
  const { page, baseUrl, api } = context;
  context.log('Favorites and recents: a visited dashboard is listed in the side nav');
  await api('POST', '/cloudwatch/dashboards', {
    name: names.dashboardName,
    body: JSON.stringify({ widgets: [] }),
  });
  await context.openPage(
    page,
    `${baseUrl}/cloudwatch/dashboards/${encodeURIComponent(names.dashboardName)}`,
    page.getByRole('heading', { level: 1, name: names.dashboardName }),
  );
  const navigation = sideNavigation(page);
  await navigation.getByText('Favorites and recents').waitFor();
  const recent = navigation.getByRole('link', { name: names.dashboardName, exact: true });
  await recent.waitFor();
  await context.screenshot(page, 'favorites-and-recents');
  await api('DELETE', `/cloudwatch/dashboards/${encodeURIComponent(names.dashboardName)}`);
}

/** @param {IngestionContext} context */
async function useTelemetryConfig(context) {
  const { page, baseUrl } = context;
  context.log('Ingestion: telemetry config and its resources');
  await context.openPage(
    page,
    `${baseUrl}/cloudwatch/ingestion`,
    page.getByRole('heading', { level: 2, name: 'Telemetry config' }),
  );
  const turnOn = page.getByRole('button', { name: 'Turn on telemetry config' });
  const turnOff = page.getByRole('button', { name: 'Turn off telemetry config' });
  await turnOn.or(turnOff).first().waitFor();
  const wasOn = await turnOff.isVisible();
  if (!wasOn) {
    await turnOn.click();
    await context.expectFlash(page, 'Telemetry config is turning on.');
  }
  await page.getByText('vpc-00000000000000001').waitFor();
  await context.screenshot(page, 'ingestion-telemetry-config');
  if (!wasOn) {
    await turnOff.click();
    await context.expectFlash(page, 'Telemetry config is turning off.');
  }
}

/** @param {IngestionContext} context */
async function useEnablementRules(context, names) {
  const { page, baseUrl } = context;
  context.log('Ingestion: create, edit and delete an enablement rule');
  await context.openPage(
    page,
    `${baseUrl}/cloudwatch/ingestion?tab=enablement-rules`,
    page.getByRole('button', { name: 'Create rule', exact: true }).first(),
  );
  await page.getByRole('button', { name: 'Create rule', exact: true }).first().click();
  await page.waitForURL('**/cloudwatch/ingestion/rules/create');
  // The list stays on screen until the lazy form page has loaded
  await page.getByRole('heading', { level: 1, name: 'Create enablement rule' }).waitFor();
  await page.getByRole('button', { name: 'Create rule', exact: true }).click();
  await page.getByText('Enter a rule name.').waitFor();
  await page.getByRole('textbox', { name: 'Rule name', exact: true }).fill(names.ruleName);
  await chooseOption(page, /^Resource type/, 'VPC');
  await chooseOption(page, /^Telemetry type/, 'Logs');
  await page
    .getByRole('textbox', { name: /^Log group name/ })
    .fill('/aws/vpc-flow-logs/<resourceId>');
  await chooseOption(page, /^Retention/, '1 week');
  await context.screenshot(page, 'ingestion-create-rule');
  await page.getByRole('button', { name: 'Create rule', exact: true }).click();
  await context.expectFlash(page, `Enablement rule ${names.ruleName} was created.`);
  await page.waitForURL('**/cloudwatch/ingestion?tab=enablement-rules');

  await page.getByRole('radio', { name: `Select ${names.ruleName}` }).check();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: `Edit ${names.ruleName}` }).waitFor();
  await chooseOption(page, /^Retention/, '1 month');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await context.expectFlash(page, `Enablement rule ${names.ruleName} was updated.`);
  await page.waitForURL('**/cloudwatch/ingestion?tab=enablement-rules');
  await context.screenshot(page, 'ingestion-enablement-rules');

  await page.getByRole('radio', { name: `Select ${names.ruleName}` }).check();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmTypedDelete(page);
  await context.expectFlash(page, `Enablement rule ${names.ruleName} was deleted.`);
}

/** @param {IngestionContext} context */
async function usePipelines(context, names) {
  const { page, baseUrl } = context;
  context.log('Ingestion: validate, create, edit and delete a pipeline');
  await context.openPage(
    page,
    `${baseUrl}/cloudwatch/ingestion/pipelines/create`,
    page.getByRole('heading', { level: 1, name: 'Create pipeline' }),
  );
  await page.locator('.ace_editor').first().waitFor();
  await page.getByRole('button', { name: 'Validate', exact: true }).click();
  await page.getByText('The configuration is valid.').waitFor();
  await page.getByRole('textbox', { name: 'Pipeline name', exact: true }).fill(names.pipelineName);
  await context.screenshot(page, 'ingestion-create-pipeline');
  await page.getByRole('button', { name: 'Create pipeline', exact: true }).click();
  await context.expectFlash(page, `Pipeline ${names.pipelineName} was created.`);
  await page.waitForURL('**/cloudwatch/ingestion?tab=pipelines');

  await page.getByRole('link', { name: names.pipelineName, exact: true }).click();
  await page.getByRole('heading', { level: 1, name: `Edit ${names.pipelineName}` }).waitFor();
  await page.locator('.ace_editor').first().waitFor();
  const configuration = await page
    .locator('.ace_editor')
    .first()
    .evaluate((element) => element.env.editor.getValue());
  if (!configuration.includes('cloudwatch_logs')) {
    throw new Error(`Unexpected pipeline configuration: ${configuration}`);
  }
  await page.getByRole('button', { name: 'Save changes' }).click();
  await context.expectFlash(page, `Pipeline ${names.pipelineName} was updated.`);
  await page.waitForURL('**/cloudwatch/ingestion?tab=pipelines');
  await context.screenshot(page, 'ingestion-pipelines');

  await page.getByRole('radio', { name: `Select ${names.pipelineName}` }).check();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmTypedDelete(page);
  await context.expectFlash(page, `Pipeline ${names.pipelineName} was deleted.`);
}

/** @param {IngestionContext} context */
async function useSetup(context) {
  const { page, baseUrl } = context;
  context.log('Setup: resource tags for telemetry and OTel enrichment');
  await context.openPage(
    page,
    `${baseUrl}/cloudwatch/setup`,
    page.getByRole('heading', { level: 2, name: 'OTel enrichment' }),
  );
  // Resource tags for telemetry comes first on the page, OTel enrichment second
  const resourceTagsButton = page.getByRole('button', { name: /^Turn (on|off)$/ }).first();
  await resourceTagsButton.waitFor();
  if ((await resourceTagsButton.textContent())?.trim() === 'Turn on') {
    await resourceTagsButton.click();
    await context.expectFlash(page, 'Resource tags for telemetry was turned on.');
    await page
      .getByText('managed-view/AWSManagedViewForResourceTagsForTelemetry', { exact: false })
      .first()
      .waitFor();
    await page.getByRole('button', { name: 'Turn off', exact: true }).first().click();
    await context.expectFlash(page, 'Resource tags for telemetry was turned off.');
  }

  const otelTurnOn = page.getByRole('button', { name: 'Turn on', exact: true }).last();
  await otelTurnOn.click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Add namespace' }).last().click();
  await dialog
    .getByRole('textbox', { name: 'Exclude namespaces - optional namespace 1' })
    .fill('AWS/Lambda');
  await context.screenshot(page, 'setup-otel-enrichment-dialog');
  await dialog.getByRole('button', { name: 'Turn on', exact: true }).click();
  await context.expectFlash(page, 'OTel enrichment was turned on.');
  await page.getByText('AWS/Lambda', { exact: true }).waitFor();
  await context.screenshot(page, 'setup');
  await page.getByRole('button', { name: 'Turn off', exact: true }).last().click();
  await context.expectFlash(page, 'OTel enrichment was turned off.');
}

/** @param {IngestionContext} context */
export async function useIngestionAndSetup(context) {
  const names = ingestionNames(context.suffix);
  await useFavoritesAndRecents(context, names);
  await useTelemetryConfig(context);
  await useEnablementRules(context, names);
  await usePipelines(context, names);
  await useSetup(context);
}

export async function cleanUpIngestion(api, suffix) {
  const names = ingestionNames(suffix);
  await api('DELETE', `/cloudwatch/dashboards/${encodeURIComponent(names.dashboardName)}`).catch(
    () => {},
  );
  await api('DELETE', `/cloudwatch/telemetry/rules/${encodeURIComponent(names.ruleName)}`).catch(
    () => {},
  );
  await api(
    'DELETE',
    `/cloudwatch/telemetry/pipelines/${encodeURIComponent(names.pipelineName)}`,
  ).catch(() => {});
}
