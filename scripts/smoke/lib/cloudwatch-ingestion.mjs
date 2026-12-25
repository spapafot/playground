// Smoke steps for the side nav's Favorites and recents, Ingestion (telemetry config, enablement
// rules, pipelines, S3 table integrations) and Setup (resource tags for telemetry, OTel
// enrichment).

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
const SMOKE_KMS_KEY_ARN =
  'arn:aws:kms:us-east-1:000000000000:key/1234abcd-12ab-34cd-56ef-1234567890ab';
const TEST_CONFIGURATION = `pipeline:
  source:
    http: {}
  processor:
    - parse_json: {}
    - add_entries:
        entries:
          - key: env
            value: smoke
  sink:
    - cloudwatch_logs: {}
`;

export function ingestionNames(suffix) {
  return {
    dashboardName: `lc-cw-smoke-recent-${suffix}`,
    ruleName: `lc-cw-smoke-rule-${suffix}`,
    wafRuleName: `lc-cw-smoke-waf-${suffix}`,
    pipelineName: `lc-cw-in-${suffix}`.toLowerCase().slice(0, MAX_PIPELINE_NAME_LENGTH),
    s3TablesRoleName: `lc-cw-s3t-${suffix}`,
    // Data source names take letters, numbers and underscores only
    s3TablesSourceName: `lc_cw_s3s_${suffix}`.replace(/[^A-Za-z0-9_]/g, '_'),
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
  await page.getByRole('textbox', { name: /^KMS key ARN/ }).fill(SMOKE_KMS_KEY_ARN);
  await page.getByRole('textbox', { name: /^Log format/ }).fill('${version} ${instance-tag}');
  await page.getByRole('textbox', { name: /^Instance tag key/ }).fill('Name');
  await page.getByRole('checkbox', { name: /^Update flow logs automatically/ }).check();
  await context.screenshot(page, 'ingestion-create-rule');
  await page.getByRole('button', { name: 'Create rule', exact: true }).click();
  await context.expectFlash(page, `Enablement rule ${names.ruleName} was created.`);
  await page.waitForURL('**/cloudwatch/ingestion?tab=enablement-rules');

  await page.getByRole('radio', { name: `Select ${names.ruleName}` }).check();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: `Edit ${names.ruleName}` }).waitFor();
  const kmsKeyArn = await page.getByRole('textbox', { name: /^KMS key ARN/ }).inputValue();
  if (kmsKeyArn !== SMOKE_KMS_KEY_ARN) throw new Error(`The rule lost its KMS key: ${kmsKeyArn}`);
  await page.getByRole('textbox', { name: /^Instance tag key/ }).waitFor();
  await chooseOption(page, /^Retention/, '1 month');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await context.expectFlash(page, `Enablement rule ${names.ruleName} was updated.`);
  await page.waitForURL('**/cloudwatch/ingestion?tab=enablement-rules');
  await context.screenshot(page, 'ingestion-enablement-rules');

  await page.getByRole('radio', { name: `Select ${names.ruleName}` }).check();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmTypedDelete(page);
  await context.expectFlash(page, `Enablement rule ${names.ruleName} was deleted.`);
  await createWafRule(context, names);
}

/** @param {IngestionContext} context */
async function createWafRule(context, names) {
  const { page, baseUrl, api } = context;
  context.log('Ingestion: a WAF enablement rule with redacted fields and a filter');
  await context.openPage(
    page,
    `${baseUrl}/cloudwatch/ingestion/rules/create`,
    page.getByRole('heading', { level: 1, name: 'Create enablement rule' }),
  );
  await page.getByRole('textbox', { name: 'Rule name', exact: true }).fill(names.wafRuleName);
  await chooseOption(page, /^Resource type/, 'WAF web ACL');
  await chooseOption(page, /^Telemetry type/, 'Logs');
  await page.getByRole('checkbox', { name: /^URI path/ }).check();
  await page.getByRole('textbox', { name: /^Redacted headers/ }).fill('cookie');
  await page.getByRole('button', { name: 'Add filter' }).click();
  await page.getByRole('button', { name: 'Create rule', exact: true }).click();
  await page.getByText('Choose a rule action or enter a label.').waitFor();
  await page.getByRole('textbox', { name: /Labels$/ }).fill('awswaf:managed:aws:bot-control');
  await chooseOption(page, /^Default behavior/, 'Drop logs');
  await context.screenshot(page, 'ingestion-create-waf-rule');
  await page.getByRole('button', { name: 'Create rule', exact: true }).click();
  await context.expectFlash(page, `Enablement rule ${names.wafRuleName} was created.`);
  await page.waitForURL('**/cloudwatch/ingestion?tab=enablement-rules');
  await api('DELETE', `/cloudwatch/telemetry/rules/${encodeURIComponent(names.wafRuleName)}`);
}

/** @param {IngestionContext} context */
async function testPipelineRecords(context) {
  const { page } = context;
  context.log('Ingestion: test a pipeline configuration with sample records');
  await page
    .locator('.ace_editor')
    .first()
    .evaluate((element, value) => element.env.editor.setValue(value, 1), TEST_CONFIGURATION);
  await page.getByRole('textbox', { name: /^Sample records/ }).fill('{"a":1}\nnot json');
  await page.getByRole('button', { name: 'Test pipeline', exact: true }).click();
  await page.getByText('1 of 2 records could not be processed.').waitFor();
  await page.getByText('{"a":1,"env":"smoke"}', { exact: true }).waitFor();
  await context.screenshot(page, 'ingestion-test-pipeline');
}

/** @param {IngestionContext} context */
async function refreshPipeline(context, names) {
  const { page } = context;
  context.log('Ingestion: refresh an active pipeline');
  const row = page.getByRole('row').filter({ hasText: names.pipelineName });
  await row.getByText('Active', { exact: true }).waitFor();
  await page.getByRole('radio', { name: `Select ${names.pipelineName}` }).check();
  await page.getByRole('button', { name: 'Refresh pipeline', exact: true }).click();
  await context.expectFlash(page, `Pipeline ${names.pipelineName} is refreshing its sources.`);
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
  await testPipelineRecords(context);
  await page.getByRole('textbox', { name: 'Pipeline name', exact: true }).fill(names.pipelineName);
  await context.screenshot(page, 'ingestion-create-pipeline');
  await page.getByRole('button', { name: 'Create pipeline', exact: true }).click();
  await context.expectFlash(page, `Pipeline ${names.pipelineName} was created.`);
  await page.waitForURL('**/cloudwatch/ingestion?tab=pipelines');
  await refreshPipeline(context, names);

  await page.getByRole('link', { name: names.pipelineName, exact: true }).click();
  await page.getByRole('heading', { level: 1, name: `Edit ${names.pipelineName}` }).waitFor();
  await page.getByText(/^Last refreshed:/).waitFor();
  await page.locator('.ace_editor').first().waitFor();
  const editor = page.locator('.ace_editor').first();
  const configuration = await editor.evaluate((element) => element.env.editor.getValue());
  if (!configuration.includes('cloudwatch_logs')) {
    throw new Error(`Unexpected pipeline configuration: ${configuration}`);
  }
  await editor.evaluate(
    (element, value) => element.env.editor.setValue(value, 1),
    `# Edited by the smoke test\n${configuration}`,
  );
  await page.getByRole('button', { name: 'Save changes' }).click();
  await context.expectFlash(page, `Pipeline ${names.pipelineName} was updated.`);
  await page.waitForURL('**/cloudwatch/ingestion?tab=pipelines');
  await context.screenshot(page, 'ingestion-pipelines');

  await page.getByRole('radio', { name: `Select ${names.pipelineName}` }).check();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmTypedDelete(page);
  await context.expectFlash(page, `Pipeline ${names.pipelineName} was deleted.`);
}

/** The account's integrations whose role is the smoke run's own. */
async function smokeIntegrationArns(api, roleName) {
  const response = await api('GET', '/cloudwatch/telemetry/s3-table-integrations');
  const { integrations = [] } = await response.json();
  return integrations
    .filter((integration) => integration.roleArn.endsWith(`:role/${roleName}`))
    .map((integration) => integration.arn);
}

/** Associates a data source with the integration on the tab, sees it listed and removes it. */
async function useS3TableDataSources(context, names) {
  const { page } = context;
  const sourceName = names.s3TablesSourceName;
  context.log('Ingestion: associate a data source with the S3 table integration and remove it');
  await page.getByText('No data sources', { exact: true }).waitFor();
  // The table's header and its empty state both have the button
  await page.getByRole('button', { name: 'Associate data source', exact: true }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('combobox', { name: 'Data source name', exact: true }).fill(sourceName);
  await dialog.getByRole('combobox', { name: 'Data source type', exact: true }).fill('flow');
  // Closes the suggestions, which can cover the footer
  await dialog.getByText('Only log events received after you associate it are delivered.').click();
  await context.screenshot(page, 'ingestion-associate-s3-table-data-source');
  await dialog.getByRole('button', { name: 'Associate data source', exact: true }).click();
  await context.expectFlash(
    page,
    `Data source ${sourceName} (flow) was associated with the S3 table integration.`,
  );
  const row = page.getByRole('row').filter({ hasText: sourceName });
  await row.getByText('Active', { exact: true }).waitFor();
  await context.screenshot(page, 'ingestion-s3-table-data-sources');

  await row.getByRole('radio').check();
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  const removeDialog = page.getByRole('dialog');
  await removeDialog.getByRole('textbox').fill('remove');
  await removeDialog.getByRole('button', { name: 'Remove', exact: true }).click();
  await context.expectFlash(
    page,
    `Data source ${sourceName} (flow) was removed from the S3 table integration.`,
  );
  // Listed as Removing while the emulator deletes its data, then gone
  await page.getByText('No data sources', { exact: true }).waitFor();
}

/** @param {IngestionContext} context */
async function useS3TableIntegrations(context, names) {
  const { page, baseUrl } = context;
  context.log('Ingestion: create an S3 table integration with a new role and delete it');
  await context.openPage(
    page,
    `${baseUrl}/cloudwatch/ingestion/s3-table-integrations/create`,
    page.getByRole('heading', { level: 1, name: 'Create S3 table integration' }),
  );
  await page
    .getByRole('radio', {
      name: 'Server-side encryption with AWS Key Management Service keys (SSE-KMS)',
    })
    .check();
  await page.getByRole('combobox', { name: 'AWS KMS key', exact: true }).fill(SMOKE_KMS_KEY_ARN);
  await page
    .getByRole('textbox', { name: 'Service role name', exact: true })
    .fill(names.s3TablesRoleName);
  await context.screenshot(page, 'ingestion-create-s3-table-integration');
  await page.getByRole('button', { name: 'Create S3 table integration', exact: true }).click();
  await context.expectFlash(page, 'The S3 table integration was created.');
  await page.waitForURL('**/cloudwatch/ingestion?tab=s3-table-integrations');

  const row = page.getByRole('row').filter({ hasText: names.s3TablesRoleName });
  await row.getByText('Active', { exact: true }).waitFor();
  await row.getByText('SSE-KMS', { exact: true }).waitFor();
  await context.screenshot(page, 'ingestion-s3-table-integrations');
  const [arn] = await smokeIntegrationArns(context.api, names.s3TablesRoleName);
  if (arn === undefined) throw new Error('The S3 table integration is missing from the API');
  await useS3TableDataSources(context, names);

  await row.getByRole('radio').check();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmTypedDelete(page);
  await context.expectFlash(page, `S3 table integration ${arn} was deleted.`);
  await page.getByText('No S3 table integrations', { exact: true }).waitFor();
  await context.api('DELETE', `/iam/roles/${encodeURIComponent(names.s3TablesRoleName)}`);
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
  await useS3TableIntegrations(context, names);
  await useSetup(context);
}

export async function cleanUpIngestion(api, suffix) {
  const names = ingestionNames(suffix);
  await api('DELETE', `/cloudwatch/dashboards/${encodeURIComponent(names.dashboardName)}`).catch(
    () => {},
  );
  for (const ruleName of [names.ruleName, names.wafRuleName]) {
    await api('DELETE', `/cloudwatch/telemetry/rules/${encodeURIComponent(ruleName)}`).catch(
      () => {},
    );
  }
  await api(
    'DELETE',
    `/cloudwatch/telemetry/pipelines/${encodeURIComponent(names.pipelineName)}`,
  ).catch(() => {});
  const integrationArns = await smokeIntegrationArns(api, names.s3TablesRoleName).catch(() => []);
  for (const arn of integrationArns) {
    const sourcesPath = `/cloudwatch/telemetry/s3-table-integrations/${encodeURIComponent(arn)}/sources`;
    const { sources = [] } = await api('GET', sourcesPath)
      .then((response) => response.json())
      .catch(() => ({}));
    for (const source of sources) {
      await api('DELETE', `${sourcesPath}/${encodeURIComponent(source.identifier)}`).catch(
        () => {},
      );
    }
    await api(
      'DELETE',
      `/cloudwatch/telemetry/s3-table-integrations/${encodeURIComponent(arn)}`,
    ).catch(() => {});
  }
  await api('DELETE', `/iam/roles/${encodeURIComponent(names.s3TablesRoleName)}`).catch(() => {});
}
