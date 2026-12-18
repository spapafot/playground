// Smoke steps for the alarm features beyond create: editing, tags, other action types, composite
// alarms and mute rules. cloudwatch.mjs runs them on its smoke alarm once it is in ALARM, before
// the alarm is deleted.

/**
 * @typedef {object} AlarmSmokeContext
 * @property {import('playwright-core').Page} page
 * @property {string} baseUrl
 * @property {string} alarmName The smoke alarm, which exists and has a topic action.
 * @property {string} suffix
 * @property {(page: import('playwright-core').Page, url: string, ready: import('playwright-core').Locator) => Promise<void>} openPage
 * @property {(page: import('playwright-core').Page, text: string) => Promise<void>} expectFlash
 * @property {(page: import('playwright-core').Page, label: string) => Promise<void>} screenshot
 * @property {(message: string) => void} log
 */

const EDITED_THRESHOLD = '20';

export function alarmFeatureNames(suffix) {
  return {
    compositeAlarmName: `lc-cw-smoke-composite-${suffix}`,
    muteRuleName: `lc-cw-smoke-mute-${suffix}`,
  };
}

function alarmPath(name) {
  return `/cloudwatch/alarms/${encodeURIComponent(name)}`;
}

async function confirmTypedDelete(page) {
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
}

/** @param {AlarmSmokeContext} context */
async function editAlarm(context) {
  const { page, baseUrl, alarmName } = context;
  context.log('Edit the alarm: threshold, a Systems Manager action and a description');
  const threshold = page.getByRole('textbox', { name: 'Threshold value' });
  await context.openPage(page, `${baseUrl}${alarmPath(alarmName)}/edit`, threshold);
  await threshold.fill(EDITED_THRESHOLD);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: 'Add Systems Manager action' }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  const name = page.getByRole('textbox', { name: 'Alarm name' });
  if (!(await name.isDisabled())) throw new Error('The alarm name can be edited');
  await page.getByRole('textbox', { name: /Alarm description/ }).fill('Edited by the smoke test');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByText('Systems Manager action: Create an OpsItem with severity 2').waitFor();
  await context.screenshot(page, 'edit-alarm-review');
  await page.getByRole('button', { name: 'Update alarm', exact: true }).click();
  await context.expectFlash(page, `Successfully updated alarm ${alarmName}.`);
  await page.getByRole('heading', { level: 1, name: alarmName }).waitFor();
  await page.getByText('Edited by the smoke test').waitFor();
  const actions = page.getByRole('table', { name: 'Alarm actions' });
  await actions.getByText('Systems Manager action').waitFor();
  await actions.getByText('Notification').waitFor();
}

/** @param {AlarmSmokeContext} context */
async function tagAlarm(context) {
  const { page, alarmName } = context;
  context.log('Tag the alarm');
  await page.getByRole('tab', { name: 'Tags' }).click();
  await page.getByRole('button', { name: 'Manage tags' }).click();
  const dialog = page.getByRole('dialog', { name: 'Manage tags' });
  await dialog.getByRole('button', { name: 'Add new tag' }).click();
  await dialog.getByRole('textbox', { name: /Key/ }).last().fill('smoke');
  await dialog.getByRole('textbox', { name: /Value/ }).last().fill('alarms');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await context.expectFlash(page, `Tags for alarm ${alarmName} updated successfully.`);
  await page.getByRole('cell', { name: 'alarms', exact: true }).waitFor();
  await context.screenshot(page, 'alarm-tags');
}

/** @param {AlarmSmokeContext} context */
async function createCompositeAlarm(context) {
  const { page, baseUrl, alarmName, suffix } = context;
  const { compositeAlarmName } = alarmFeatureNames(suffix);
  context.log(`Create composite alarm ${compositeAlarmName} from the list selection`);
  const checkbox = page.getByRole('checkbox', { name: `${alarmName} is not selected` });
  await context.openPage(page, `${baseUrl}/cloudwatch/alarms`, checkbox);
  await checkbox.check();
  await page.getByRole('button', { name: 'Create composite alarm', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: 'Create composite alarm' }).waitFor();
  await page.getByRole('textbox', { name: 'Alarm name' }).fill(compositeAlarmName);
  await page.getByRole('button', { name: 'Rule editor' }).click();
  const rule = page.getByRole('textbox', { name: 'Alarm rule' });
  if ((await rule.inputValue()) !== `ALARM("${alarmName}")`) {
    throw new Error(`Unexpected composite rule: ${await rule.inputValue()}`);
  }
  await context.screenshot(page, 'create-composite-alarm');
  await page.getByRole('button', { name: 'Create composite alarm', exact: true }).click();
  await context.expectFlash(page, `Successfully created alarm ${compositeAlarmName}.`);
  await page.getByRole('heading', { level: 1, name: compositeAlarmName }).waitFor();
  await page.getByText('Composite alarm', { exact: true }).waitFor();
  await page.getByRole('tab', { name: 'Alarms in the rule' }).click();
  const children = page.getByRole('table', { name: 'Alarms in the rule' });
  await children.getByRole('link', { name: alarmName }).waitFor();
  await context.screenshot(page, 'composite-alarm-detail');
}

/** @param {AlarmSmokeContext} context */
async function createAndDeleteMuteRule(context) {
  const { page, baseUrl, alarmName, suffix } = context;
  const { muteRuleName } = alarmFeatureNames(suffix);
  context.log(`Create mute rule ${muteRuleName}`);
  const name = page.getByRole('textbox', { name: 'Name', exact: true });
  await context.openPage(page, `${baseUrl}/cloudwatch/alarm-mute-rules/create`, name);
  await name.fill(muteRuleName);
  await page.getByRole('textbox', { name: 'Cron expression' }).fill('0 2 * * *');
  await page.getByRole('button', { name: /^Alarms/ }).click();
  await page.getByRole('option', { name: alarmName, exact: true }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Create mute rule', exact: true }).click();
  await context.expectFlash(page, `Successfully created mute rule ${muteRuleName}.`);
  await page.getByRole('heading', { level: 1, name: muteRuleName }).waitFor();
  await page.getByText('cron(0 2 * * *)').waitFor();
  await page.getByRole('link', { name: alarmName }).waitFor();
  await context.screenshot(page, 'mute-rule-detail');

  context.log('Mute rules tab, then delete the rule from its page');
  await page.getByRole('link', { name: 'Mute rules' }).first().click();
  await page.getByRole('link', { name: muteRuleName }).click();
  await page.getByRole('heading', { level: 1, name: muteRuleName }).waitFor();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmTypedDelete(page);
  await context.expectFlash(page, `Mute rule ${muteRuleName} was deleted.`);
  await page.getByRole('link', { name: muteRuleName }).waitFor({ state: 'detached' });
}

/** @param {AlarmSmokeContext} context */
async function deleteCompositeAlarm(context) {
  const { page, baseUrl, suffix } = context;
  const { compositeAlarmName } = alarmFeatureNames(suffix);
  context.log('Delete the composite alarm, so the smoke alarm can go');
  const heading = page.getByRole('heading', { level: 1, name: compositeAlarmName });
  await context.openPage(page, `${baseUrl}${alarmPath(compositeAlarmName)}`, heading);
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await context.expectFlash(page, `Successfully deleted alarm ${compositeAlarmName}.`);
}

/** @param {AlarmSmokeContext} context */
export async function useAlarmFeatures(context) {
  await editAlarm(context);
  await tagAlarm(context);
  await createCompositeAlarm(context);
  await createAndDeleteMuteRule(context);
  await deleteCompositeAlarm(context);
}

/** Removes what a failed run left: the composite alarm before the alarm it uses. */
export async function cleanUpAlarmFeatures(api, suffix) {
  const { compositeAlarmName, muteRuleName } = alarmFeatureNames(suffix);
  await api('DELETE', `/cloudwatch/alarm-mute-rules/${encodeURIComponent(muteRuleName)}`).catch(
    () => {},
  );
  await api('DELETE', alarmPath(compositeAlarmName)).catch(() => {});
}
