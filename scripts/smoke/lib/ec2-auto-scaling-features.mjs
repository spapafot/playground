// The second half of the Auto Scaling smoke test: the settings, notifications and metrics of a
// group, step scaling, scheduled actions, the actions on its instances, lifecycle hooks, the warm
// pool and instance refreshes. Every step starts on the group's detail page and ends there.

const HEARTBEAT_SECONDS = '30';
const SHORT_HEARTBEAT_ERROR = 'Enter a whole number from 30 to 7200.';

/** Opens a tab of the detail page. */
async function openTab(page, name) {
  await page.getByRole('tab', { name, exact: true }).click();
}

/** The table or container with this heading, which has its own Actions menu. */
function section(page, heading) {
  return page
    .locator('[class*="awsui_root"]')
    .filter({ has: page.getByRole('heading', { name: heading, level: 2 }) })
    .last();
}

async function chooseAction(page, heading, action) {
  await section(page, heading).getByRole('button', { name: 'Actions', exact: true }).click();
  await page.getByRole('menuitem', { name: action, exact: true }).click();
}

async function chooseOption(page, scope, field, option) {
  await scope.getByRole('button', { name: field }).click();
  await page.getByRole('option', { name: option }).first().click();
}

async function confirmDeletion(page) {
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
}

async function editSettings({ page, flash, groupName, screenshot }) {
  await openTab(page, 'Details');
  await page.getByRole('button', { name: 'Edit advanced configurations' }).click();
  const dialog = page.getByRole('dialog');
  await chooseOption(page, dialog, /Choose processes to suspend/, /AZ rebalance/);
  await page.keyboard.press('Escape');
  await dialog.getByRole('spinbutton', { name: /Maximum instance lifetime/ }).fill('7');
  await screenshot('edit-advanced');
  await dialog.getByRole('button', { name: 'Update' }).click();
  await dialog.waitFor({ state: 'hidden' });
  await flash(`Successfully updated Auto Scaling group ${groupName}.`);
  await page.getByText('AZ rebalance', { exact: true }).waitFor();
  await page.getByText('604800 seconds', { exact: true }).waitFor();

  await openTab(page, 'Tags');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await dialog.getByRole('button', { name: 'Add tag' }).click();
  await dialog.getByPlaceholder('Enter key').last().fill('team');
  await dialog.getByRole('button', { name: 'Update' }).click();
  await flash(`Successfully updated the tags of Auto Scaling group ${groupName}.`);
  await page.getByText('team', { exact: true }).waitFor();
}

async function useNotificationsAndMetrics({ page, flash, topicName, screenshot }) {
  await openTab(page, 'Activity');
  await page.getByRole('button', { name: 'Create notification' }).click();
  const dialog = page.getByRole('dialog');
  await chooseOption(page, dialog, /^SNS topic/, new RegExp(topicName));
  await dialog.getByRole('button', { name: 'Create', exact: true }).click();
  await flash(`Successfully created the notification for ${topicName}.`);
  await page.getByRole('link', { name: topicName, exact: true }).waitFor();
  await page.getByRole('radio', { name: `Select ${topicName}` }).check();
  await chooseAction(page, /^Activity notifications/, 'Delete');
  await confirmDeletion(page);
  await flash(`Notification ${topicName} was deleted.`);

  await openTab(page, 'Monitoring');
  await page.getByRole('button', { name: 'Enable', exact: true }).click();
  await flash('Successfully enabled group metrics collection.');
  await page.getByRole('heading', { name: 'Desired capacity (count)' }).waitFor();
  await screenshot('monitoring');
}

async function useStepScaling({ page, flash, alarmName, screenshot, waitForRunningInstances }) {
  const policyName = 'lc steps';
  await openTab(page, 'Automatic scaling');
  await page.getByRole('button', { name: 'Create dynamic scaling policy' }).click();
  await chooseOption(page, page, /^Policy type/, 'Step scaling');
  await page.getByRole('textbox', { name: 'Scaling policy name' }).fill(policyName);
  await chooseOption(page, page, /^CloudWatch alarm/, new RegExp(alarmName));
  await page.getByRole('button', { name: 'Add step' }).click();
  await page.getByRole('textbox', { name: /Step 1: upper bound/ }).fill('85');
  await page.getByRole('spinbutton', { name: /Step 2: amount/ }).fill('2');
  await screenshot('create-step-policy');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await flash(`Successfully created scaling policy ${policyName}.`);

  await openTab(page, 'Automatic scaling');
  await page.getByText('Add 1 capacity units when 70 <= CPUUtilization < 85').waitFor();
  await page.getByRole('link', { name: alarmName, exact: true }).waitFor();
  await page.getByRole('button', { name: `Actions for ${policyName}` }).click();
  await page.getByRole('menuitem', { name: 'Execute' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Metric value' }).fill('75');
  await dialog.getByRole('button', { name: 'Execute' }).click();
  await flash(`Successfully executed scaling policy ${policyName}.`);
  await waitForRunningInstances(2);

  await page.getByRole('button', { name: `Actions for ${policyName}` }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await confirmDeletion(page);
  await flash(`Scaling policy ${policyName} was deleted.`);
}

async function useScheduledActions({ page, flash, screenshot }) {
  const actionName = 'lc-nightly';
  await openTab(page, 'Automatic scaling');
  await page.getByRole('button', { name: 'Create scheduled action' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill(actionName);
  await dialog.getByRole('spinbutton', { name: /Desired capacity/ }).fill('1');
  await chooseOption(page, dialog, /^Recurrence/, 'Every day');
  await screenshot('create-scheduled-action');
  await dialog.getByRole('button', { name: 'Create', exact: true }).click();
  await flash(`Successfully created scheduled action ${actionName}.`);

  await page.getByRole('radio', { name: `Select ${actionName}` }).check();
  await chooseAction(page, /^Scheduled actions/, 'Edit');
  await dialog.getByRole('spinbutton', { name: /Max/ }).fill('2');
  await dialog.getByRole('button', { name: 'Update' }).click();
  await flash(`Successfully updated scheduled action ${actionName}.`);

  await chooseAction(page, /^Scheduled actions/, 'Delete');
  await confirmDeletion(page);
  await flash(`Scheduled action ${actionName} was deleted.`);
}

async function moveInstances(context) {
  const { page, flash, groupName, screenshot, readGroup, waitForRunningInstances } = context;
  await openTab(page, 'Instance management');
  const [instance] = (await readGroup()).instances;
  const { instanceId } = instance;
  const select = () => page.getByRole('checkbox', { name: `Select ${instanceId}` }).check();
  const dialog = page.getByRole('dialog');

  await select();
  await chooseAction(page, /^Instances/, 'Set scale-in protection');
  await flash(`Successfully set scale-in protection: ${instanceId}.`);
  await page.getByText('Scale-in', { exact: true }).waitFor();

  await chooseAction(page, /^Instances/, 'Set to Standby');
  await dialog.getByRole('button', { name: 'Set to Standby' }).click();
  await flash(`Successfully set to Standby: ${instanceId}.`);
  await page.getByRole('cell', { name: 'Standby', exact: true }).waitFor();
  await screenshot('standby');
  await chooseAction(page, /^Instances/, 'Set to InService');
  await flash(`Successfully set to InService: ${instanceId}.`);
  await waitForRunningInstances(2);

  await chooseAction(page, /^Instances/, 'Detach');
  await dialog.getByRole('button', { name: 'Detach' }).click();
  await flash(`Successfully detached: ${instanceId}.`);
  await waitForRunningInstances(1);

  await page.getByRole('button', { name: 'Attach instances' }).click();
  await chooseOption(page, dialog, /^Instances/, new RegExp(instanceId));
  await page.keyboard.press('Escape');
  await dialog.getByRole('button', { name: 'Attach', exact: true }).click();
  await flash(`Successfully attached 1 instance to Auto Scaling group ${groupName}.`);
  await waitForRunningInstances(2);
}

async function useLifecycleHooksAndWarmPool({ page, flash, groupName, screenshot }) {
  const hookName = 'lc-prepare';
  const dialog = page.getByRole('dialog');
  await openTab(page, 'Instance management');
  await page.getByRole('button', { name: 'Create lifecycle hook' }).click();
  await dialog.getByRole('textbox', { name: 'Lifecycle hook name' }).fill(hookName);
  await dialog.getByRole('spinbutton', { name: /Heartbeat timeout/ }).fill('5');
  await dialog.getByRole('button', { name: 'Create', exact: true }).click();
  await dialog.getByText(SHORT_HEARTBEAT_ERROR).waitFor();
  await dialog.getByRole('spinbutton', { name: /Heartbeat timeout/ }).fill(HEARTBEAT_SECONDS);
  await dialog.getByRole('button', { name: 'Create', exact: true }).click();
  await flash(`Successfully created lifecycle hook ${hookName}.`);
  await page.getByRole('radio', { name: `Select ${hookName}` }).check();
  await chooseAction(page, /^Lifecycle hooks/, 'Delete');
  await confirmDeletion(page);
  await flash(`Lifecycle hook ${hookName} was deleted.`);

  await page.getByRole('button', { name: 'Create warm pool' }).click();
  await dialog.getByRole('spinbutton', { name: /Minimum warm pool size/ }).fill('1');
  await dialog.getByRole('spinbutton', { name: /Maximum prepared capacity/ }).fill('3');
  await dialog.getByRole('button', { name: 'Create', exact: true }).click();
  await flash(`Successfully created the warm pool of ${groupName}.`);
  await page.getByText('Warmed:Stopped', { exact: true }).waitFor();
  await screenshot('warm-pool');
  await page.getByRole('button', { name: 'Delete warm pool' }).click();
  await confirmDeletion(page);
  await flash(`Warm pool of ${groupName} was deleted.`);
  await page.getByText('No warm pool', { exact: true }).waitFor();
}

async function refreshInstances({ page, flash, groupName, screenshot }) {
  await openTab(page, 'Instance refresh');
  await page.getByRole('button', { name: 'Start instance refresh' }).click();
  const dialog = page.getByRole('dialog');
  await screenshot('start-instance-refresh');
  await dialog.getByRole('button', { name: 'Start instance refresh' }).click();
  await flash(`Successfully started an instance refresh of ${groupName}.`);
  await chooseAction(page, /^Instance refreshes/, 'Cancel');
  await flash('The instance refresh is being cancelled. Replaced instances stay.');
  await page.getByText('Cancelled', { exact: true }).waitFor();
  await screenshot('instance-refreshes');
}

/** Walks the features in an order in which each leaves the group ready for the next. */
export async function useGroupFeatures(context) {
  const steps = [
    ['Edit the settings and tags', editSettings],
    ['Activity notifications and group metrics', useNotificationsAndMetrics],
    ['Step scaling policy: create, execute, delete', useStepScaling],
    ['Scheduled actions', useScheduledActions],
    ['Protection, standby, detach and attach', moveInstances],
    ['Lifecycle hooks and warm pool', useLifecycleHooksAndWarmPool],
    ['Instance refresh', refreshInstances],
  ];
  for (const [label, step] of steps) {
    context.log(label);
    await step(context);
  }
}
