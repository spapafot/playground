// Smoke steps for the dashboard page's variables, custom widgets and explorer widgets.
// cloudwatch.mjs runs them on its saved dashboard (a line widget and a text widget).

/**
 * @typedef {object} DashboardWidgetsContext
 * @property {import('playwright-core').Page} page
 * @property {string} baseUrl
 * @property {string} suffix
 * @property {string} dashboardName
 * @property {string} textWidgetHeading
 * @property {(method: string, path: string, body?: unknown) => Promise<Response>} api
 * @property {(page: import('playwright-core').Page, url: string, ready: import('playwright-core').Locator) => Promise<void>} openPage
 * @property {(page: import('playwright-core').Page, text: string) => Promise<void>} expectFlash
 * @property {(page: import('playwright-core').Page, label: string) => Promise<void>} screenshot
 * @property {(message: string) => void} log
 */

const CHANGED_HEADING = 'Variables work';
const CUSTOM_WIDGET_TITLE = 'Smoke custom widget';
const CONFIRMATION = 'Reboot it?';
/**
 * Answers as the console's samples do: Markdown documentation with a YAML example for describe,
 * HTML with the parameter, the dashboard and a cwdb-action that calls the function itself (with
 * the widget's form field), and Markdown for that action's call.
 */
function customWidgetSource(functionName) {
  return `export const handler = async (event) => {
  if (event.describe) return ['## Says hello', '', '\`\`\`yaml', 'name: smoke', '\`\`\`'].join('\\n');
  if (event.action === 'reboot') return { markdown: '# Rebooted ' + event.widgetContext.forms.all.note };
  return '<h1>Hello ' + event.name + '</h1><p>' + event.widgetContext.dashboardName + '</p>' +
    '<input name="note" value="now"><a class="btn">Reboot</a>' +
    '<cwdb-action action="call" display="popup" confirmation="${CONFIRMATION}" ' +
    'endpoint="${functionName}">{"action": "reboot"}</cwdb-action>';
};
`;
}

let customWidgetRoleName = null;

export function dashboardWidgetsNames(suffix) {
  return { customWidgetFunction: `lc-cw-smoke-cwf-${suffix}` };
}

async function chooseWidgetType(page, typeLabel) {
  await page.getByRole('button', { name: 'Add widget' }).first().click();
  const typeDialog = page.getByRole('dialog', { name: 'Add widget' });
  await typeDialog.getByRole('radio', { name: typeLabel, exact: true }).check();
  await typeDialog.getByRole('button', { name: 'Next' }).click();
}

async function saveDashboard(context) {
  const { page, dashboardName } = context;
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await context.expectFlash(page, `Dashboard ${dashboardName} saved.`);
  await page.getByText('The dashboard has unsaved changes.').waitFor({ state: 'detached' });
}

/** @param {DashboardWidgetsContext} context */
async function useVariables(context) {
  const { page, textWidgetHeading } = context;
  context.log('Dashboard variables: a pattern variable with radio buttons on the text widget');
  await page.getByRole('button', { name: 'Actions', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Create a variable' }).click();
  const dialog = page.getByRole('dialog', { name: 'Create a variable' });
  await dialog.getByRole('radio', { name: /^Pattern variable/ }).check();
  await dialog
    .getByRole('textbox', { name: 'What pattern do you want your variable to change?' })
    .fill(textWidgetHeading);
  await dialog.getByText('Changes 1 widget.').waitFor();
  await dialog.getByRole('radio', { name: 'Radio button', exact: true }).check();
  await dialog
    .getByRole('textbox', { name: 'Create your custom values' })
    .fill(`${textWidgetHeading}, Original\n${CHANGED_HEADING}, Changed`);
  await dialog.getByRole('button', { name: 'Secondary settings' }).click();
  await dialog.getByRole('textbox', { name: 'Input label' }).fill('Heading');
  await context.screenshot(page, 'dashboard-variable-editor');
  await dialog.getByRole('button', { name: 'Add variable', exact: true }).click();
  await dialog.waitFor({ state: 'detached' });

  const variables = page.getByRole('group', { name: 'Dashboard variables' });
  await variables.getByRole('radio', { name: 'Changed', exact: true }).check();
  await page.getByRole('heading', { name: CHANGED_HEADING }).waitFor();
  await page.waitForURL(/var-pattern=/);
  await variables.getByRole('radio', { name: 'Original', exact: true }).check();
  await page.getByRole('heading', { name: textWidgetHeading }).waitFor();
  await saveDashboard(context);
  await context.screenshot(page, 'dashboard-variables');
}

/** @param {DashboardWidgetsContext} context */
async function createCustomWidgetFunction(context) {
  const { api } = context;
  const { customWidgetFunction } = dashboardWidgetsNames(context.suffix);
  const created = await api('POST', '/lambda/functions', {
    functionName: customWidgetFunction,
    runtime: 'nodejs22.x',
    executionRole: { type: 'create' },
  });
  if (!created.ok) throw new Error(`Creating ${customWidgetFunction} answered ${created.status}.`);
  const { function: detail } = await created.json();
  customWidgetRoleName = detail.role.split('/').pop();
  const deployed = await api('PUT', `/lambda/functions/${customWidgetFunction}/code`, {
    files: [{ path: 'index.mjs', content: customWidgetSource(customWidgetFunction) }],
  });
  if (!deployed.ok)
    throw new Error(`Deploying ${customWidgetFunction} answered ${deployed.status}.`);
}

/** @param {DashboardWidgetsContext} context */
async function useCustomWidget(context) {
  const { page } = context;
  const { customWidgetFunction } = dashboardWidgetsNames(context.suffix);
  context.log(`Custom widget: show what ${customWidgetFunction} returns`);
  await createCustomWidgetFunction(context);
  await chooseWidgetType(page, 'Custom widget');
  const dialog = page.getByRole('dialog', { name: 'Add custom widget' });
  await dialog.getByRole('combobox', { name: 'Lambda function' }).fill(customWidgetFunction);
  await dialog.getByRole('heading', { name: 'Add custom widget' }).click();
  // Get documentation shows the function's Markdown and fills in the parameters Preview uses
  await dialog.getByRole('button', { name: 'Get documentation' }).click();
  await dialog.getByRole('heading', { name: 'Says hello' }).waitFor();
  await dialog
    .getByText("The parameters were filled in from the documentation's example.")
    .waitFor();
  await dialog.getByRole('textbox', { name: 'Widget title - optional' }).fill(CUSTOM_WIDGET_TITLE);
  await dialog.getByRole('button', { name: 'Preview widget' }).click();
  await dialog
    .frameLocator(`iframe[title="${CUSTOM_WIDGET_TITLE}"]`)
    .getByRole('heading', { name: 'Hello smoke' })
    .waitFor();
  await dialog.getByRole('button', { name: 'Create widget' }).click();
  await dialog.waitFor({ state: 'detached' });
  const frame = page.frameLocator(`iframe[title="${CUSTOM_WIDGET_TITLE}"]`);
  await frame.getByRole('heading', { name: 'Hello smoke' }).waitFor();
  await frame.getByText(context.dashboardName).waitFor();
  await saveDashboard(context);
  await context.screenshot(page, 'dashboard-custom-widget');
  await useCustomWidgetAction(context);
}

/** The widget's cwdb-action: confirm, then the function's answer shows in a pop-up. */
async function useCustomWidgetAction(context) {
  const { page } = context;
  context.log('Custom widget: run its cwdb-action');
  const frame = page.locator(`iframe[title="${CUSTOM_WIDGET_TITLE}"]`).contentFrame();
  await frame.getByRole('button', { name: 'Reboot' }).click();
  const confirmation = page.getByRole('dialog', { name: 'Confirm action' });
  await confirmation.getByText(CONFIRMATION).waitFor();
  await confirmation.getByRole('button', { name: 'Confirm' }).click();
  await confirmation.waitFor({ state: 'detached' });
  const popup = page.getByRole('dialog', { name: CUSTOM_WIDGET_TITLE });
  // The function read the widget's form field from widgetContext.forms.all
  await popup.getByRole('heading', { name: 'Rebooted now' }).waitFor();
  await context.screenshot(page, 'dashboard-custom-widget-action');
  await popup.getByRole('button', { name: 'Close' }).click();
  await popup.waitFor({ state: 'detached' });
}

/** @param {DashboardWidgetsContext} context */
async function useExplorerWidget(context) {
  const { page, baseUrl, dashboardName } = context;
  const { customWidgetFunction } = dashboardWidgetsNames(context.suffix);
  context.log('Explorer widget: Invocations of the custom widget function');
  // A fresh load lists the metrics the custom widget's calls published
  await context.openPage(
    page,
    `${baseUrl}/cloudwatch/dashboards/${dashboardName}`,
    page.getByRole('heading', { level: 1, name: dashboardName }),
  );
  await chooseWidgetType(page, 'Explorer');
  const dialog = page.getByRole('dialog', { name: 'Add explorer widget' });
  await dialog.getByRole('button', { name: /^Resource type/ }).click();
  await page.getByRole('option', { name: /^Lambda functions/ }).click();
  await dialog.getByRole('button', { name: /^Metrics/ }).click();
  await page.getByRole('option', { name: 'Invocations', exact: true }).click();
  await page.keyboard.press('Escape');
  await dialog.getByRole('button', { name: /^From: FunctionName/ }).click();
  await page.getByRole('option', { name: customWidgetFunction, exact: true }).click();
  await page.keyboard.press('Escape');
  await dialog.getByRole('button', { name: 'Create widget' }).click();
  await dialog.waitFor({ state: 'detached' });
  const widget = page.getByRole('listitem', { name: 'Explorer', exact: true });
  await widget.getByText('Invocations (Average)').waitFor();
  await widget.getByText('Loading chart').waitFor({ state: 'detached' });
  await saveDashboard(context);
  await context.screenshot(page, 'dashboard-explorer-widget');
}

/** @param {DashboardWidgetsContext} context */
export async function useDashboardWidgets(context) {
  await useVariables(context);
  await useCustomWidget(context);
  await useExplorerWidget(context);
}

/**
 * The customer managed policies only this role uses: Playground's Lambda API makes one when it
 * creates an execution role, and deleting the role only detaches it.
 */
async function ownCustomerManagedPolicyArns(api, roleName) {
  const response = await api('GET', `/iam/roles/${encodeURIComponent(roleName)}/policies`).catch(
    () => null,
  );
  const body = response?.ok ? await response.json().catch(() => null) : null;
  return (body?.policies ?? [])
    .filter(
      (policy) =>
        policy.type === 'Customer managed' && policy.attachmentCount === 1 && policy.policyArn,
    )
    .map((policy) => policy.policyArn);
}

/**
 * Deletes the custom widget's function, its log group, its role and the managed policy made with
 * the role, if they are still there.
 */
export async function cleanUpDashboardWidgets(api, suffix) {
  const { customWidgetFunction } = dashboardWidgetsNames(suffix);
  if (customWidgetRoleName === null) {
    const response = await api('GET', `/lambda/functions/${customWidgetFunction}`).catch(
      () => null,
    );
    const body = response?.ok ? await response.json().catch(() => null) : null;
    customWidgetRoleName = body?.function?.role?.split('/').pop() ?? null;
  }
  await api('DELETE', `/lambda/functions/${customWidgetFunction}`).catch(() => {});
  await api(
    'DELETE',
    `/cloudwatch/log-groups/${encodeURIComponent(`/aws/lambda/${customWidgetFunction}`)}`,
  ).catch(() => {});
  if (customWidgetRoleName !== null) {
    const policyArns = await ownCustomerManagedPolicyArns(api, customWidgetRoleName);
    // Deleting the role detaches its policies first, so the policies can be deleted after it
    await api('DELETE', `/iam/roles/${encodeURIComponent(customWidgetRoleName)}`).catch(() => {});
    for (const policyArn of policyArns) {
      await api('DELETE', `/iam/policies/${encodeURIComponent(policyArn)}`).catch(() => {});
    }
  }
}
