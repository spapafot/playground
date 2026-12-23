// Browser smoke test for the EC2 Recycle Bin: a retention rule from create to delete, and a
// volume that goes to the bin and comes back. Needs the API, the web dev server and the emulator
// running.
// Usage: node scripts/smoke/ec2-recycle-bin.mjs [screenshot directory]
//
// The rules match a tag of this run, so they keep no resource of anyone else. The lock dialogs
// are opened and never confirmed: a locked rule stays in the emulator for at least 7 days.
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const suffix = uniqueSuffix();
const RULES_PATH = '/ec2/recycle-bin/rules';
const TAG_KEY = 'lc-ec2-bin-smoke';
const ruleName = `lc-ec2-bin-${suffix}`;
const POLL_INTERVAL_MS = 250;
const POLL_ATTEMPTS = 60;
let volumeId = null;

async function waitForVolumeState(page, state) {
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
    const response = await api('GET', `/ec2/volumes/${volumeId}`);
    if (response.ok && (await response.json()).volume.state === state) return;
    await page.waitForTimeout(POLL_INTERVAL_MS);
  }
  throw new Error(`Volume ${volumeId} did not become ${state}.`);
}

async function openRuleAction(page, name) {
  await page.getByRole('button', { name: 'Actions for the retention rule' }).click();
  await page.getByRole('menuitem', { name }).click();
}

await runSmoke({
  name: 'ec2-recycle-bin',
  warmUpPaths: [
    '/ec2/recycle-bin',
    '/ec2/recycle-bin?tab=rules',
    RULES_PATH + '/create',
    RULES_PATH + '/00000000000',
    RULES_PATH + '/00000000000/edit',
    '/ec2/volumes',
    '/ec2/snapshots',
  ],
  async walk({ page, log, openPage, screenshot, expectText, chooseOption, confirmDeletion }) {
    log('Look at the lock settings of a new rule');
    await openPage('/ec2/recycle-bin?tab=rules');
    await page.getByRole('button', { name: 'Create retention rule' }).first().click();
    await page.getByRole('heading', { level: 1, name: 'Create retention rule' }).waitFor();
    await page.getByRole('checkbox', { name: 'Apply to all resources' }).check();
    await page.getByRole('radio', { name: 'Lock', exact: true }).check();
    await expectText('A locked rule cannot be deleted for at least 7 days');
    await screenshot('create-locked-rule');
    await page.getByRole('radio', { name: 'Unlock', exact: true }).check();
    await page.getByRole('checkbox', { name: 'Apply to all resources' }).uncheck();

    log(`Create retention rule ${ruleName} for volumes with a tag`);
    await page.getByRole('textbox', { name: 'Retention rule name' }).fill(ruleName);
    await chooseOption('Resource type', 'EBS volumes');
    await page.getByRole('button', { name: 'Add new tag' }).first().click();
    await page.getByPlaceholder('Enter key').first().fill(TAG_KEY);
    await page.getByPlaceholder('Enter value').first().fill(suffix);
    await page.getByRole('spinbutton', { name: 'Retention period (days)' }).fill('3');
    await screenshot('create-rule');
    await page.getByRole('button', { name: 'Create retention rule', exact: true }).click();
    await expectText(`Successfully created retention rule ${ruleName}.`);
    await page.getByText('Available', { exact: true }).waitFor();
    await screenshot('rule-details');

    log('Edit the rule');
    await openRuleAction(page, 'Edit retention rule');
    await page.getByRole('heading', { level: 1, name: 'Edit retention rule' }).waitFor();
    await page.getByRole('spinbutton', { name: 'Retention period (days)' }).fill('2');
    await screenshot('edit-rule');
    await page.getByRole('button', { name: 'Save retention rule' }).click();
    await expectText(`Successfully updated retention rule ${ruleName}.`);
    await page.getByText('2 days', { exact: true }).waitFor();
    await page.getByText('Available', { exact: true }).waitFor();

    log('Delete a volume that the rule covers');
    const created = await api('POST', '/ec2/volumes', {
      availabilityZone: 'us-east-1a',
      volumeType: 'gp3',
      sizeGiB: 1,
      tags: [{ key: TAG_KEY, value: suffix }],
    });
    volumeId = (await created.json()).volume.volumeId;
    await waitForVolumeState(page, 'available');
    await api('DELETE', `/ec2/volumes/${volumeId}`);
    await openPage('/ec2/volumes');
    await page.getByRole('button', { name: 'Recycle Bin' }).click();
    await page.getByRole('radio', { name: `Select ${volumeId}` }).check();
    await screenshot('recycled-volume');

    log('Recover the volume');
    await page.getByRole('button', { name: 'Recover' }).click();
    await page
      .getByRole('dialog', { name: 'Recover volume' })
      .getByRole('button', { name: 'Recover', exact: true })
      .click();
    await expectText(`Successfully recovered ${volumeId}.`);
    await waitForVolumeState(page, 'available');

    log('Open the bin from the snapshots list');
    await openPage('/ec2/snapshots');
    await page.getByRole('button', { name: 'Recycle Bin' }).click();
    await page.getByRole('tab', { name: 'Retention rules' }).click();
    await page.getByRole('radio', { name: `Select ${ruleName}` }).check();
    await screenshot('rules-list');

    log('Delete the rule');
    await openRuleAction(page, 'Delete retention rule');
    await confirmDeletion();
    await expectText(`Retention rule ${ruleName} was deleted.`);
  },
  async cleanUp() {
    const response = await api('GET', RULES_PATH);
    for (const rule of (await response.json()).rules) {
      if (rule.name === ruleName) await api('DELETE', `${RULES_PATH}/${rule.ruleId}`);
    }
    if (!volumeId) return;
    // The volume is still in the bin when a step failed before it was recovered
    await api('POST', `/ec2/recycle-bin/resources/EBS_VOLUME/${volumeId}/restore`).catch(() => {});
    await api('DELETE', `/ec2/volumes/${volumeId}`);
  },
});
