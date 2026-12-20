// Smoke steps for the alarm features beyond create: editing, tags, other action types, composite
// alarms with the parent alarms tab, mute rules and log alarms. cloudwatch.mjs runs them on its
// smoke alarm once it is in ALARM, edits a metric math alarm on the same metric with a wall clock
// window and a warm-up, and switches the alarm to anomaly detection last, before the
// alarm is deleted. The anomaly detector that switch creates stays after the alarm is deleted,
// as in CloudWatch, so cloudwatch.mjs removes it through the emulator SDK.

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
const ANOMALY_BAND_WIDTH = '3';

const QUERY_ALARM_PERIODS = '15';

const LOG_ALARM_QUERY = 'fields @message | filter @message like /ERROR/';

export function alarmFeatureNames(suffix) {
  return {
    compositeAlarmName: `lc-cw-smoke-composite-${suffix}`,
    muteRuleName: `lc-cw-smoke-mute-${suffix}`,
    logAlarmName: `lc-cw-smoke-log-alarm-${suffix}`,
    logAlarmGroupName: `/lc-cw-smoke/log-alarm-${suffix}`,
    logAlarmRoleName: `lc-cw-smoke-log-alarm-role-${suffix}`,
    mathAlarmName: `lc-cw-smoke-math-${suffix}`,
    queryAlarmName: `lc-cw-smoke-query-${suffix}`,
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
  const rule = page.getByRole('textbox', { name: 'Alarm rule', exact: true });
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
  await children.getByRole('link', { name: alarmName, exact: true }).waitFor();
  await context.screenshot(page, 'composite-alarm-detail');

  context.log('Open the smoke alarm from the rule and find the composite in its parent alarms');
  await children.getByRole('link', { name: alarmName, exact: true }).click();
  await page.getByRole('heading', { level: 1, name: alarmName }).waitFor();
  await page.getByRole('tab', { name: 'Parent alarms' }).click();
  const parents = page.getByRole('table', { name: 'Parent alarms' });
  await parents.getByRole('link', { name: compositeAlarmName, exact: true }).waitFor();
  await context.screenshot(page, 'parent-alarms');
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
  await page.getByRole('link', { name: alarmName, exact: true }).waitFor();
  await context.screenshot(page, 'mute-rule-detail');

  context.log('Edit the mute rule description');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: `Edit ${muteRuleName}` }).waitFor();
  await page.getByRole('textbox', { name: /^Description/ }).fill('Edited by the smoke test');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await context.expectFlash(page, `Successfully updated mute rule ${muteRuleName}.`);
  await page.getByRole('heading', { level: 1, name: muteRuleName }).waitFor();
  await page.getByText('Edited by the smoke test').waitFor();

  context.log('Mute rules tab, then delete the rule from its page');
  await page.getByRole('link', { name: 'Mute rules' }).first().click();
  await page.getByRole('link', { name: muteRuleName, exact: true }).click();
  await page.getByRole('heading', { level: 1, name: muteRuleName }).waitFor();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmTypedDelete(page);
  await context.expectFlash(page, `Mute rule ${muteRuleName} was deleted.`);
  await page.getByRole('link', { name: muteRuleName, exact: true }).waitFor({ state: 'detached' });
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

/** The API through the web server, which proxies /api in development and serves it when packaged. */
async function requestApi(context, method, apiPath, body) {
  const response = await context.page.request.fetch(`${context.baseUrl}/api${apiPath}`, {
    method,
    data: body,
  });
  if (!response.ok() && response.status() !== 404) {
    throw new Error(`${method} ${apiPath} answered ${response.status()}: ${await response.text()}`);
  }
}

/** @param {AlarmSmokeContext} context */
async function createEditAndDeleteLogAlarm(context) {
  const { page, baseUrl, suffix } = context;
  const { logAlarmName, logAlarmGroupName, logAlarmRoleName } = alarmFeatureNames(suffix);
  // The smoke log group is gone by now, so the log alarm gets its own
  await requestApi(context, 'POST', '/cloudwatch/log-groups', { name: logAlarmGroupName });
  try {
    context.log(`Create log alarm ${logAlarmName} with a new query role`);
    const logsSource = page.getByRole('radio', { name: /^Logs/ });
    await context.openPage(page, `${baseUrl}/cloudwatch/alarms/create`, logsSource);
    await logsSource.click();
    await page.getByRole('button', { name: /Log groups/ }).click();
    await page.getByRole('option', { name: logAlarmGroupName, exact: true }).click();
    await page.keyboard.press('Escape');
    await page
      .getByRole('textbox', { name: 'Query', exact: true })
      .fill(`${LOG_ALARM_QUERY} | stats count(*)`);
    await page.getByRole('textbox', { name: 'Threshold value' }).fill('0');
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByText(/^Remove the stats command/).waitFor();
    await page.getByRole('textbox', { name: 'Query', exact: true }).fill(LOG_ALARM_QUERY);
    await page.getByRole('textbox', { name: 'Service role name' }).fill(logAlarmRoleName);
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByRole('button', { name: 'Add notification' }).waitFor();
    if ((await page.getByRole('button', { name: 'Add Auto Scaling action' }).count()) > 0) {
      throw new Error('A log alarm offers Auto Scaling actions');
    }
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByRole('textbox', { name: 'Alarm name' }).fill(logAlarmName);
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByText('Every 5 minutes').waitFor();
    await context.screenshot(page, 'create-log-alarm-review');
    await page.getByRole('button', { name: 'Create alarm', exact: true }).click();
    await context.expectFlash(page, `Successfully created alarm ${logAlarmName}.`);

    context.log('Open the log alarm, its history, and edit its threshold');
    await page.getByRole('link', { name: logAlarmName, exact: true }).click();
    await page.getByRole('heading', { level: 1, name: logAlarmName }).waitFor();
    await page.getByText('Log alarm', { exact: true }).waitFor();
    await page.getByText(LOG_ALARM_QUERY).first().waitFor();
    await page.getByRole('link', { name: logAlarmGroupName, exact: true }).waitFor();
    await page.getByRole('tab', { name: 'History' }).click();
    await page.getByText('Configuration update').first().waitFor();
    await context.screenshot(page, 'log-alarm-detail');
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    const threshold = page.getByRole('textbox', { name: 'Threshold value' });
    await threshold.waitFor();
    if (!(await page.getByRole('radio', { name: /^Logs/ }).isDisabled())) {
      throw new Error('The data source of a log alarm can be changed');
    }
    await threshold.fill('1');
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByRole('button', { name: 'Add notification' }).waitFor();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByRole('textbox', { name: 'Alarm name' }).waitFor();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByRole('button', { name: 'Update alarm', exact: true }).click();
    await context.expectFlash(page, `Successfully updated alarm ${logAlarmName}.`);
    await page.getByRole('heading', { level: 1, name: logAlarmName }).waitFor();
    await page
      .getByText(/^count\(\*\) > 1 for 1 out of 1 query result/)
      .first()
      .waitFor();

    context.log('Delete the log alarm');
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
    await context.expectFlash(page, `Successfully deleted alarm ${logAlarmName}.`);
  } finally {
    await requestApi(context, 'DELETE', `/iam/roles/${encodeURIComponent(logAlarmRoleName)}`);
    await requestApi(
      context,
      'DELETE',
      `/cloudwatch/log-groups/${encodeURIComponent(logAlarmGroupName)}`,
    );
  }
}

/**
 * A metric math alarm on the smoke alarm's metric, made through the API, then edited in the
 * wizard: a new expression, a wall clock window and a warm-up, shown on the alarm page.
 * @param {AlarmSmokeContext} context
 */
async function editMathAlarm(context) {
  const { page, baseUrl, alarmName, suffix } = context;
  const { mathAlarmName } = alarmFeatureNames(suffix);
  context.log('Edit a metric math alarm with a wall clock window and a warm-up');
  const response = await page.request.get(`${baseUrl}/api${alarmPath(alarmName)}`);
  const { alarm } = await response.json();
  const metric = {
    namespace: alarm.namespace,
    metricName: alarm.metricName,
    dimensions: alarm.dimensions,
    statistic: 'Maximum',
  };
  await requestApi(context, 'POST', '/cloudwatch/alarms', {
    name: mathAlarmName,
    namespace: alarm.namespace,
    metricName: alarm.metricName,
    dimensions: alarm.dimensions,
    statistic: 'Maximum',
    period: 60,
    evaluationPeriods: 1,
    datapointsToAlarm: 1,
    threshold: 1000,
    comparisonOperator: 'GreaterThanThreshold',
    treatMissingData: 'missing',
    math: {
      expression: 'm1 + m2',
      label: 'Smoke total',
      metrics: [
        { id: 'm1', ...metric },
        { id: 'm2', ...metric, statistic: 'Minimum' },
      ],
    },
    alarmActions: [],
    okActions: [],
    insufficientDataActions: [],
  });
  const expression = page.getByRole('textbox', { name: 'Expression', exact: true });
  await context.openPage(page, `${baseUrl}${alarmPath(mathAlarmName)}/edit`, expression);
  await expression.fill('(m1 + m2) / 2');
  await page.getByRole('radio', { name: /^Wall clock window/ }).check();
  await page.getByRole('checkbox', { name: /^Delay evaluation/ }).check();
  await page.getByRole('textbox', { name: 'Warm-up duration in minutes' }).fill('45');
  // The whole warm-up: otherwise it ends as soon as the metric's data fills the window
  await page.getByRole('checkbox', { name: /^Wait for the whole warm-up period/ }).check();
  await context.screenshot(page, 'edit-math-alarm');
  for (let step = 0; step < 3; step += 1) {
    await page.getByRole('button', { name: 'Next', exact: true }).click();
  }
  await page.getByText('Wall clock window (UTC)').waitFor();
  await page.getByRole('button', { name: 'Update alarm', exact: true }).click();
  await context.expectFlash(page, `Successfully updated alarm ${mathAlarmName}.`);
  await page.getByRole('heading', { level: 1, name: mathAlarmName }).waitFor();
  await page.getByText('(m1 + m2) / 2', { exact: true }).waitFor();
  await page.getByText('Wall clock window (UTC)').waitFor();
  await page.getByText('In warm-up: not evaluated yet').waitFor();
  await context.screenshot(page, 'math-alarm');
  await requestApi(context, 'DELETE', alarmPath(mathAlarmName));
}

/**
 * Creates an alarm on a GROUP BY Metrics Insights query over the smoke alarm's metric, which is
 * in ALARM, and waits on its page for the group in alarm.
 * @param {AlarmSmokeContext} context
 */
async function createQueryAlarm(context) {
  const { page, baseUrl, alarmName, suffix } = context;
  const { queryAlarmName } = alarmFeatureNames(suffix);
  context.log('Create an alarm on a Metrics Insights query with GROUP BY');
  const response = await page.request.get(`${baseUrl}/api${alarmPath(alarmName)}`);
  const { alarm } = await response.json();
  const [dimension] = alarm.dimensions;
  const groupBy = dimension ? ` GROUP BY "${dimension.name}"` : '';
  const sql = `SELECT MAX("${alarm.metricName}") FROM "${alarm.namespace}"${groupBy}`;
  const queryTile = page.getByRole('radio', { name: /^Metrics Insights query/ });
  await context.openPage(page, `${baseUrl}/cloudwatch/alarms/create`, queryTile);
  await queryTile.check();
  await page.getByRole('button', { name: 'Editor', exact: true }).click();
  const editor = page.locator('.ace_editor').first();
  await editor.waitFor();
  await editor.evaluate((element, value) => element.env.editor.setValue(value, 1), sql);
  await page.getByRole('button', { name: /^Period/ }).click();
  await page.getByRole('option', { name: '1 minute', exact: true }).click();
  // The smoke alarm's metric breaches its threshold of 10, so a threshold of 1 breaches too.
  // Its data was published minutes ago, so the alarm looks back 15 one-minute periods.
  await page.getByRole('textbox', { name: 'Threshold value' }).fill('1');
  await page.getByRole('textbox', { name: 'Evaluation periods' }).fill(QUERY_ALARM_PERIODS);
  await page.getByLabel('Alarm query preview chart').waitFor();
  await context.screenshot(page, 'create-query-alarm');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('textbox', { name: 'Alarm name' }).fill(queryAlarmName);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByText(sql, { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Create alarm', exact: true }).click();
  await context.expectFlash(page, `Successfully created alarm ${queryAlarmName}.`);
  await context.openPage(
    page,
    `${baseUrl}${alarmPath(queryAlarmName)}`,
    page.getByRole('heading', { level: 1, name: queryAlarmName }),
  );
  await page.getByText(sql, { exact: true }).waitFor();
  if (dimension) {
    await page.getByRole('tab', { name: 'Contributors' }).click();
    // Alarms are evaluated on each whole minute: the group shows once the alarm is in ALARM
    await page
      .getByText(`${dimension.name} = ${dimension.value}`, { exact: true })
      .waitFor({ timeout: 130_000 });
  }
  await context.screenshot(page, 'query-alarm');
  await requestApi(context, 'DELETE', alarmPath(queryAlarmName));
}

/** @param {AlarmSmokeContext} context */
export async function useAlarmFeatures(context) {
  await editAlarm(context);
  await tagAlarm(context);
  await createCompositeAlarm(context);
  await createAndDeleteMuteRule(context);
  await deleteCompositeAlarm(context);
  await createEditAndDeleteLogAlarm(context);
  await editMathAlarm(context);
  await createQueryAlarm(context);
}

/**
 * Turns the smoke alarm into an anomaly detection alarm. It runs after the dashboard steps,
 * which show the alarm in ALARM, because the alarm's state starts over.
 * @param {AlarmSmokeContext} context
 */
export async function useAnomalyDetection(context) {
  const { page, baseUrl, alarmName } = context;
  context.log('Edit the alarm to use an anomaly detection band');
  const anomalyTile = page.getByRole('radio', { name: /^Anomaly detection/ });
  await context.openPage(page, `${baseUrl}${alarmPath(alarmName)}/edit`, anomalyTile);
  await anomalyTile.check();
  await page.getByRole('textbox', { name: 'Anomaly detection threshold' }).fill(ANOMALY_BAND_WIDTH);
  await context.screenshot(page, 'edit-alarm-anomaly-detection');
  for (let step = 0; step < 3; step += 1) {
    await page.getByRole('button', { name: 'Next', exact: true }).click();
  }
  await page.getByText('Anomaly detection threshold').waitFor();
  await page.getByRole('button', { name: 'Update alarm', exact: true }).click();
  await context.expectFlash(page, `Successfully updated alarm ${alarmName}.`);
  await page.getByRole('heading', { level: 1, name: alarmName }).waitFor();
  await page.getByText('Anomaly detection', { exact: true }).first().waitFor();
  await context.screenshot(page, 'anomaly-detection-alarm');
}

/** Removes what a failed run left: the composite alarm before the alarm it uses. */
export async function cleanUpAlarmFeatures(api, suffix) {
  const {
    compositeAlarmName,
    muteRuleName,
    logAlarmName,
    logAlarmGroupName,
    logAlarmRoleName,
    mathAlarmName,
    queryAlarmName,
  } = alarmFeatureNames(suffix);
  await api('DELETE', `/cloudwatch/alarm-mute-rules/${encodeURIComponent(muteRuleName)}`).catch(
    () => {},
  );
  await api('DELETE', alarmPath(compositeAlarmName)).catch(() => {});
  await api('DELETE', alarmPath(logAlarmName)).catch(() => {});
  await api('DELETE', alarmPath(mathAlarmName)).catch(() => {});
  await api('DELETE', alarmPath(queryAlarmName)).catch(() => {});
  await api('DELETE', `/iam/roles/${encodeURIComponent(logAlarmRoleName)}`).catch(() => {});
  await api('DELETE', `/cloudwatch/log-groups/${encodeURIComponent(logAlarmGroupName)}`).catch(
    () => {},
  );
}
