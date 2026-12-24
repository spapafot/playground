import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { expectErrorInDialog } from '../components/ec2-component-test-utils';
import { ec2Paths } from '../ec2-paths';
import type { RecycledResource, RetentionRule } from './recycle-bin-api';

const RULE_ID = '00000000001';
const RULES_URL = '/api/ec2/recycle-bin/rules';
const RULE_URL = `${RULES_URL}/${RULE_ID}`;
const SNAPSHOTS_URL = '/api/ec2/recycle-bin/resources?resourceType=EBS_SNAPSHOT';
const VOLUMES_URL = '/api/ec2/recycle-bin/resources?resourceType=EBS_VOLUME';

function retentionRule(overrides: Partial<RetentionRule> = {}): RetentionRule {
  return {
    ruleId: RULE_ID,
    arn: `arn:aws:rbin:us-east-1:000000000000:rule/${RULE_ID}`,
    name: 'nightly',
    description: null,
    resourceType: 'EBS_SNAPSHOT',
    retentionDays: 14,
    status: 'available',
    resourceTags: [{ key: 'env', value: 'prod' }],
    excludeResourceTags: [],
    lockState: 'unlocked',
    unlockDelayDays: null,
    unlocksAt: null,
    tags: [{ key: 'Name', value: 'nightly' }],
    ...overrides,
  };
}

const REGION_RULE = retentionRule({ resourceTags: [] });

const RECYCLED_SNAPSHOT: RecycledResource = {
  resourceId: 'snap-0a',
  resourceType: 'EBS_SNAPSHOT',
  name: null,
  description: 'before upgrade',
  volumeId: 'vol-0a',
  sizeGiB: null,
  enteredAt: '2026-12-20T10:00:00.000Z',
  exitsAt: '2027-01-03T10:00:00.000Z',
};

async function openRuleAction(user: UserEvent, name: string): Promise<void> {
  await user.click(await screen.findByRole('button', { name: 'Actions for the retention rule' }));
  await user.click(screen.getByRole('menuitem', { name }));
}

describe('Recycle Bin resources', () => {
  it('should recover the selected snapshot', async () => {
    // Arrange
    const user = userEvent.setup();
    let resources = [RECYCLED_SNAPSHOT];
    mockApi({
      [SNAPSHOTS_URL]: () => ({ body: { resources } }),
      'POST /api/ec2/recycle-bin/resources/EBS_SNAPSHOT/snap-0a/restore': () => {
        resources = [];
        return { status: 204 };
      },
    });
    renderApp(ec2Paths.recycleBin);
    await user.click(await screen.findByRole('radio', { name: 'Select snap-0a' }));
    await user.click(screen.getByRole('button', { name: 'Recover' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Recover snapshot' }));

    // Act
    await user.click(dialog.getByRole('button', { name: 'Recover' }));

    // Assert
    expect(await screen.findByText('Successfully recovered snap-0a.')).toBeInTheDocument();
    expect(await screen.findByText('No snapshots in the Recycle Bin')).toBeInTheDocument();
  });

  it('should say in the dialog that a snapshot has left the bin and refresh the list', async () => {
    // Arrange
    const user = userEvent.setup();
    const message =
      'snap-0a is no longer in the Recycle Bin. It was recovered or deleted permanently.';
    let resources = [RECYCLED_SNAPSHOT];
    mockApi({
      [SNAPSHOTS_URL]: () => ({ body: { resources } }),
      'POST /api/ec2/recycle-bin/resources/EBS_SNAPSHOT/snap-0a/restore': () => {
        resources = [];
        return { status: 404, body: errorBody('RecycledResourceNotFound', message) };
      },
    });
    renderApp(ec2Paths.recycleBin);
    await user.click(await screen.findByRole('radio', { name: 'Select snap-0a' }));
    await user.click(screen.getByRole('button', { name: 'Recover' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Recover snapshot' }));

    // Act
    await user.click(dialog.getByRole('button', { name: 'Recover' }));

    // Assert
    expect(await dialog.findByRole('alert')).toHaveTextContent(message);
    expect(await screen.findByText('No snapshots in the Recycle Bin')).toBeInTheDocument();
  });

  it('should show the resources of the type in the address and of another type', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [VOLUMES_URL]: {
        body: {
          resources: [
            { ...RECYCLED_SNAPSHOT, resourceId: 'vol-0b', resourceType: 'EBS_VOLUME', sizeGiB: 8 },
          ],
        },
      },
      [SNAPSHOTS_URL]: { body: { resources: [RECYCLED_SNAPSHOT] } },
    });
    renderApp(ec2Paths.recycleBinResources('EBS_VOLUME'));
    const volumeRow = (await screen.findByRole('rowheader', { name: 'vol-0b' })).closest('tr');

    // Act
    await user.click(screen.getByRole('button', { name: /Resource type/ }));
    await user.click(await screen.findByRole('option', { name: 'EBS snapshots' }));

    // Assert
    expect(volumeRow).toHaveTextContent('8 GiB');
    expect(await screen.findByRole('rowheader', { name: 'snap-0a' })).toBeInTheDocument();
  });

  it('should open from the snapshots list', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      '/api/ec2/snapshots?scope=self': { body: { snapshots: [] } },
      [SNAPSHOTS_URL]: { body: { resources: [] } },
    });
    renderApp(ec2Paths.snapshots);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Recycle Bin' }));

    // Assert
    expect(await screen.findByText('No snapshots in the Recycle Bin')).toBeInTheDocument();
  });
});

describe('Retention rules', () => {
  it('should list what each rule covers and delete one', async () => {
    // Arrange
    const user = userEvent.setup();
    const every = retentionRule({
      ruleId: '00000000002',
      name: null,
      resourceType: 'EC2_IMAGE',
      resourceTags: [],
      excludeResourceTags: [
        { key: 'keep', value: null },
        { key: 'env', value: 'dev' },
      ],
      lockState: 'locked',
    });
    let rules = [retentionRule(), every];
    mockApi({
      [RULES_URL]: () => ({ body: { rules } }),
      [`DELETE ${RULE_URL}`]: () => {
        rules = [every];
        return { status: 204 };
      },
    });
    renderApp(ec2Paths.retentionRules);
    const tagRow = (await screen.findByRole('link', { name: RULE_ID })).closest('tr');
    const everyRow = screen.getByRole('link', { name: '00000000002' }).closest('tr');
    expect(tagRow).toHaveTextContent('EBS snapshots with 1 tag');
    expect(tagRow).toHaveTextContent('14 days');
    expect(everyRow).toHaveTextContent('All AMIs but those with 2 tags');
    expect(everyRow).toHaveTextContent('Locked');
    await user.click(screen.getByRole('radio', { name: 'Select nightly' }));
    await openRuleAction(user, 'Delete retention rule');
    const dialog = within(screen.getByRole('dialog', { name: 'Delete retention rule' }));
    await user.type(dialog.getByRole('textbox'), 'delete');

    // Act
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Retention rule nightly was deleted.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('link', { name: RULE_ID })).toBeNull());
  });
});

describe('Create retention rule', () => {
  async function openForm() {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`POST ${RULES_URL}`]: { status: 201, body: { rule: { ruleId: RULE_ID } } },
      [RULE_URL]: { body: { rule: retentionRule() } },
    });
    renderApp(ec2Paths.createRetentionRule);
    await screen.findByRole('heading', { level: 1, name: /Create retention rule/ });
    const submit = screen.getByRole('button', { name: 'Create retention rule' });
    const sentRules = () => getRequestBodies(fetchMock, 'POST', RULES_URL);
    return { user, submit, sentRules };
  }

  async function chooseType(user: UserEvent, name: string): Promise<void> {
    await user.click(screen.getByRole('button', { name: /Resource type/ }));
    await user.click(await screen.findByRole('option', { name }));
  }

  it('should create a rule for resources with a tag', async () => {
    // Arrange
    const { user, submit, sentRules } = await openForm();
    await user.type(screen.getByRole('textbox', { name: /Retention rule name/ }), 'nightly');
    await user.click(submit);
    expect(screen.getByText('Add a tag, or apply the rule to all resources.')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Add new tag' })[0] as HTMLElement);
    await user.type(screen.getByPlaceholderText('Enter key'), 'env');

    // Act
    await user.click(submit);

    // Assert
    expect(
      await screen.findByText('Successfully created retention rule nightly.'),
    ).toBeInTheDocument();
    expect(sentRules()).toEqual([
      {
        name: 'nightly',
        resourceType: 'EBS_SNAPSHOT',
        retentionDays: 7,
        resourceTags: [{ key: 'env', value: null }],
        excludeResourceTags: [],
        tags: [],
      },
    ]);
  });

  it('should keep volumes for 7 days at most', async () => {
    // Arrange
    const { user, submit, sentRules } = await openForm();
    await chooseType(user, 'EBS volumes');
    await user.click(screen.getByRole('checkbox', { name: 'Apply to all resources' }));
    const days = screen.getByRole('spinbutton', { name: /Retention period/ });
    await user.clear(days);
    await user.type(days, '8');

    // Act
    await user.click(submit);

    // Assert
    expect(
      screen.getByText('Enter a whole number of days from 1 to 7 for volumes.'),
    ).toBeInTheDocument();
    expect(sentRules()).toEqual([]);
  });

  it('should lock a rule only after the consequence was confirmed', async () => {
    // Arrange
    const { user, submit, sentRules } = await openForm();
    expect(screen.getByRole('radio', { name: 'Lock' })).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: 'Apply to all resources' }));
    await user.click(screen.getByRole('radio', { name: 'Lock' }));
    expect(
      screen.getByText('A locked rule cannot be deleted for at least 7 days'),
    ).toBeInTheDocument();
    await user.click(submit);
    expect(screen.getByText('Confirm that you understand this.')).toBeInTheDocument();
    expect(sentRules()).toEqual([]);

    // Act
    await user.click(screen.getByRole('checkbox', { name: /I understand/ }));
    await user.click(submit);

    // Assert
    await waitFor(() =>
      expect(sentRules()).toEqual([
        {
          resourceType: 'EBS_SNAPSHOT',
          retentionDays: 7,
          resourceTags: [],
          excludeResourceTags: [],
          unlockDelayDays: 7,
          tags: [],
        },
      ]),
    );
  });
});

describe('Edit retention rule', () => {
  it('should send only the changed settings and keep the resource type', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [RULE_URL]: { body: { rule: retentionRule({ description: 'Keep' }) } },
      [`PATCH ${RULE_URL}`]: { status: 204 },
    });
    renderApp(ec2Paths.editRetentionRule(RULE_ID));
    const days = await screen.findByRole('spinbutton', { name: /Retention period/ });
    expect(screen.getByRole('button', { name: /Resource type/ })).toBeDisabled();
    await user.clear(days);
    await user.type(days, '30');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save retention rule' }));

    // Assert
    expect(
      await screen.findByText('Successfully updated retention rule nightly.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', RULE_URL)).toEqual([{ retentionDays: 30 }]);
  });

  it('should send an empty description and both kinds of tags when they change', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [RULE_URL]: { body: { rule: retentionRule({ description: 'Keep' }) } },
      [`PATCH ${RULE_URL}`]: { status: 204 },
    });
    renderApp(ec2Paths.editRetentionRule(RULE_ID));
    await user.clear(await screen.findByRole('textbox', { name: /description/ }));
    await user.click(screen.getByRole('checkbox', { name: 'Apply to all resources' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save retention rule' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PATCH', RULE_URL)).toEqual([
        { description: '', resourceTags: [], excludeResourceTags: [] },
      ]),
    );
  });
});

describe('Retention rule details', () => {
  it('should lock a rule for every resource with the chosen unlock delay', async () => {
    // Arrange
    const user = userEvent.setup();
    let rule = REGION_RULE;
    const fetchMock = mockApi({
      [RULE_URL]: () => ({ body: { rule } }),
      [`PUT ${RULE_URL}/lock`]: () => {
        rule = { ...rule, lockState: 'locked', unlockDelayDays: 10 };
        return { status: 204 };
      },
    });
    renderApp(ec2Paths.retentionRule(RULE_ID));
    await screen.findByText('All snapshots');
    await openRuleAction(user, 'Lock retention rule');
    const dialog = within(screen.getByRole('dialog', { name: 'Lock retention rule' }));
    const days = dialog.getByRole('spinbutton', { name: /Unlock delay period/ });
    await user.clear(days);
    await user.type(days, '10');
    await user.click(dialog.getByRole('button', { name: 'Lock' }));
    expect(dialog.getByText('Confirm that you understand this.')).toBeInTheDocument();
    await user.click(dialog.getByRole('checkbox', { name: /I understand/ }));

    // Act
    await user.click(dialog.getByRole('button', { name: 'Lock' }));

    // Assert
    expect(
      await screen.findByText('Successfully locked retention rule nightly.'),
    ).toBeInTheDocument();
    expect(await screen.findByText('Locked')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${RULE_URL}/lock`)).toEqual([
      { unlockDelayDays: 10 },
    ]);
  });

  it('should start to unlock a locked rule, which cannot be changed until then', async () => {
    // Arrange
    const user = userEvent.setup();
    let rule: RetentionRule = { ...REGION_RULE, lockState: 'locked', unlockDelayDays: 7 };
    mockApi({
      [RULE_URL]: () => ({ body: { rule } }),
      [`DELETE ${RULE_URL}/lock`]: () => {
        rule = {
          ...rule,
          lockState: 'pending_unlock',
          unlocksAt: '2027-01-05T10:00:00.000Z',
        };
        return { status: 204 };
      },
    });
    renderApp(ec2Paths.retentionRule(RULE_ID));
    await screen.findByText('Locked');
    await openRuleAction(user, 'Unlock retention rule');
    const dialog = within(screen.getByRole('dialog', { name: 'Unlock retention rule' }));

    // Act
    await user.click(dialog.getByRole('button', { name: 'Unlock' }));

    // Assert
    expect(await screen.findByText('Unlocking')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Actions for the retention rule' }));
    for (const name of ['Edit', 'Delete']) {
      expect(
        screen.getByRole('menuitem', { name: new RegExp(`^${name} retention rule`) }),
      ).toHaveAttribute('aria-disabled', 'true');
    }
  });

  it.each([
    {
      action: 'Lock retention rule',
      route: `PUT ${RULE_URL}/lock`,
      button: 'Lock',
      header: 'Failed to lock the retention rule',
    },
    {
      action: 'Unlock retention rule',
      lockState: 'locked' as const,
      route: `DELETE ${RULE_URL}/lock`,
      button: 'Unlock',
      header: 'Failed to unlock the retention rule',
    },
  ])(
    'should say in the dialog: $header',
    async ({ action, route, button, header, lockState = 'unlocked' }) => {
      // Arrange
      const user = userEvent.setup();
      const message = 'The rule changed meanwhile.';
      const rule: RetentionRule = { ...REGION_RULE, lockState, unlockDelayDays: 7 };
      mockApi({
        [RULE_URL]: { body: { rule } },
        [route]: { status: 409, body: errorBody('ConflictException', message) },
      });
      renderApp(ec2Paths.retentionRule(RULE_ID));
      await openRuleAction(user, action);
      const dialog = within(screen.getByRole('dialog', { name: action }));
      const acknowledgement = dialog.queryByRole('checkbox');
      if (acknowledgement) await user.click(acknowledgement);

      // Act
      await user.click(dialog.getByRole('button', { name: button }));

      // Assert
      await expectErrorInDialog(action, { header, message });
    },
  );

  it('should lock an unlocking rule again with the delay it has', async () => {
    // Arrange
    const user = userEvent.setup();
    let rule: RetentionRule = {
      ...REGION_RULE,
      lockState: 'pending_unlock',
      unlockDelayDays: 14,
      unlocksAt: '2027-01-05T10:00:00.000Z',
    };
    const fetchMock = mockApi({
      [RULE_URL]: () => ({ body: { rule } }),
      [`PUT ${RULE_URL}/lock`]: () => {
        rule = { ...rule, lockState: 'locked', unlocksAt: null };
        return { status: 204 };
      },
    });
    renderApp(ec2Paths.retentionRule(RULE_ID));
    await screen.findByText('Unlocking');
    await openRuleAction(user, 'Lock retention rule');
    const dialog = within(screen.getByRole('dialog', { name: 'Lock retention rule' }));
    expect(dialog.getByRole('spinbutton', { name: /Unlock delay period/ })).toBeDisabled();
    await user.click(dialog.getByRole('checkbox', { name: /I understand/ }));

    // Act
    await user.click(dialog.getByRole('button', { name: 'Lock' }));

    // Assert
    expect(await screen.findByText('Locked')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${RULE_URL}/lock`)).toEqual([
      { unlockDelayDays: 14 },
    ]);
  });

  it('should show the not-found state', async () => {
    // Arrange
    mockApi({ [RULE_URL]: { status: 404, body: errorBody('NOT_FOUND', 'No such rule') } });

    // Act
    renderApp(ec2Paths.retentionRule(RULE_ID));

    // Assert
    expect(await screen.findByText('Retention rule not found')).toBeInTheDocument();
  });
});
