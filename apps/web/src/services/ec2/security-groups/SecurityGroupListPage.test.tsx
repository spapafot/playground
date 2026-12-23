import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import { changeSeenByListFirst } from '../row-loss-test-utils';
import {
  allTrafficOut,
  createGroup,
  createRule,
  GROUP_ID,
  OTHER_GROUP_ID,
  SECURITY_GROUPS_API,
  VPC_ID,
} from './security-group-test-data';

const defaultGroup = createGroup({
  groupId: OTHER_GROUP_ID,
  groupName: 'default',
  name: null,
  description: 'default VPC security group',
  inboundRuleCount: 1,
  tags: [],
});

function rowOf(text: string): HTMLElement {
  const row = screen.getByRole('link', { name: text }).closest('tr');
  if (!row) throw new Error(`No row for ${text}`);
  return row;
}

/** Answers what the page saves as files, in order. */
function catchDownloads(): () => Promise<string[]> {
  const createObjectUrl = vi.fn<(blob: Blob) => string>(() => 'blob:groups');
  URL.createObjectURL = createObjectUrl as typeof URL.createObjectURL;
  URL.revokeObjectURL = () => undefined;
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  return () => Promise.all(createObjectUrl.mock.calls.map(([blob]) => blob.text()));
}

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(URL, 'createObjectURL');
  Reflect.deleteProperty(URL, 'revokeObjectURL');
});

describe('SecurityGroupListPage', () => {
  it('should list the groups with their names and permission entries', async () => {
    // Arrange
    mockApi({ [SECURITY_GROUPS_API]: { body: { securityGroups: [createGroup(), defaultGroup] } } });

    // Act
    renderApp(ec2Paths.securityGroups);

    // Assert
    expect(await screen.findByRole('link', { name: GROUP_ID })).toHaveAttribute(
      'href',
      `/ec2/security-groups/${GROUP_ID}`,
    );
    const webRow = within(rowOf(GROUP_ID));
    expect(webRow.getByText('web tier')).toBeInTheDocument();
    expect(webRow.getByText('2 Permission entries')).toBeInTheDocument();
    expect(within(rowOf(OTHER_GROUP_ID)).getAllByText('1 Permission entry')).toHaveLength(2);
    expect(screen.getByRole('heading', { level: 1, name: /Security Groups/ })).toHaveTextContent(
      '(2)',
    );
    expect(screen.getByPlaceholderText('Find security groups by attribute or tag')).toBeVisible();
  });

  it('should link the VPC ID to the VPC page', async () => {
    // Arrange
    mockApi({ [SECURITY_GROUPS_API]: { body: { securityGroups: [createGroup()] } } });

    // Act
    renderApp(ec2Paths.securityGroups);

    // Assert
    await screen.findByRole('link', { name: GROUP_ID });
    expect(within(rowOf(GROUP_ID)).getByRole('link', { name: VPC_ID })).toHaveAttribute(
      'href',
      `/vpc/vpcs/${VPC_ID}`,
    );
  });

  it('should delete the selected group after the typed confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    const fetchMock = mockApi({
      [SECURITY_GROUPS_API]: () => ({ body: { securityGroups: isDeleted ? [] : [createGroup()] } }),
      [`${SECURITY_GROUPS_API}/${GROUP_ID}`]: { body: { securityGroup: createGroup() } },
      [`DELETE ${SECURITY_GROUPS_API}/${GROUP_ID}`]: changeSeenByListFirst(() => {
        isDeleted = true;
      }),
    });
    renderApp(ec2Paths.securityGroups);
    await user.click(await screen.findByRole('checkbox', { name: `Select ${GROUP_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete security groups' }));
    const dialog = await screen.findByRole('dialog');

    // Act
    await user.type(within(dialog).getByPlaceholderText('delete'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText(`Successfully deleted security group ${GROUP_ID}`),
    ).toBeInTheDocument();
    expect(await screen.findByText('No security groups')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const deletes = fetchMock.mock.calls.filter(
      ([, init]) => (init as RequestInit | undefined)?.method === 'DELETE',
    );
    expect(deletes.map(([input]) => String(input))).toEqual([`${SECURITY_GROUPS_API}/${GROUP_ID}`]);
  });

  it('should show the emulator message when the group is in use', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [SECURITY_GROUPS_API]: { body: { securityGroups: [createGroup()] } },
      [`${SECURITY_GROUPS_API}/${GROUP_ID}`]: { body: { securityGroup: createGroup() } },
      [`DELETE ${SECURITY_GROUPS_API}/${GROUP_ID}`]: {
        status: 409,
        body: errorBody('DependencyViolation', `resource ${GROUP_ID} has a dependent object`),
      },
    });
    renderApp(ec2Paths.securityGroups);
    await user.click(await screen.findByRole('checkbox', { name: `Select ${GROUP_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete security groups' }));
    const dialog = await screen.findByRole('dialog');

    // Act
    await user.type(within(dialog).getByPlaceholderText('delete'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText(`Failed to delete security group ${GROUP_ID}`),
    ).toBeInTheDocument();
    expect(screen.getByText(`resource ${GROUP_ID} has a dependent object`)).toBeInTheDocument();
  });

  it('should keep the single-group actions disabled without a selection', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [SECURITY_GROUPS_API]: { body: { securityGroups: [createGroup()] } } });
    renderApp(ec2Paths.securityGroups);
    await screen.findByRole('link', { name: GROUP_ID });

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions' }));

    // Assert
    expect(screen.getByRole('menuitem', { name: 'Edit inbound rules' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('menuitem', { name: 'Delete security groups' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should show the empty state with Create security group', async () => {
    // Arrange
    mockApi({ [SECURITY_GROUPS_API]: { body: { securityGroups: [] } } });

    // Act
    renderApp(ec2Paths.securityGroups);

    // Assert
    expect(await screen.findByText('No security groups')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Create security group' })).toHaveLength(2);
  });

  describe('Export to CSV', () => {
    const RULES_LABEL = 'Export security groups inbound/outbound rules to CSV';

    it('should export every group when none is selected', async () => {
      // Arrange
      const user = userEvent.setup();
      const downloads = catchDownloads();
      mockApi({
        [SECURITY_GROUPS_API]: { body: { securityGroups: [createGroup(), defaultGroup] } },
      });
      renderApp(ec2Paths.securityGroups);
      await screen.findByRole('link', { name: GROUP_ID });

      // Act
      await user.click(screen.getByRole('button', { name: 'Export security groups to CSV' }));

      // Assert
      const lines = (await downloads())[0]?.split('\r\n') ?? [];
      expect(lines).toHaveLength(3);
      expect(lines[0]).toMatch(/^Name,Security group ID,Security group name,/);
      expect(lines[2]).toContain(OTHER_GROUP_ID);
    });

    it('should export the rules of the selected group, inbound rules first', async () => {
      // Arrange
      const user = userEvent.setup();
      const downloads = catchDownloads();
      const inboundRule = createRule({ ruleId: 'sgr-0a', description: 'web, public' });
      mockApi({
        [SECURITY_GROUPS_API]: { body: { securityGroups: [createGroup(), defaultGroup] } },
        [`${SECURITY_GROUPS_API}/${GROUP_ID}`]: { body: { securityGroup: createGroup() } },
        [`${SECURITY_GROUPS_API}/rules`]: {
          body: {
            securityGroupRules: [
              { ...allTrafficOut, groupId: OTHER_GROUP_ID, direction: 'outbound' },
              { ...allTrafficOut, ruleId: 'sgr-0b', groupId: GROUP_ID, direction: 'outbound' },
              { ...inboundRule, groupId: GROUP_ID, direction: 'inbound' },
            ],
          },
        },
      });
      renderApp(ec2Paths.securityGroups);
      await user.click(await screen.findByRole('checkbox', { name: `Select ${GROUP_ID}` }));

      // Act
      await user.click(screen.getByRole('button', { name: 'More export options' }));
      await user.click(await screen.findByRole('menuitem', { name: RULES_LABEL }));
      await waitFor(async () => expect(await downloads()).toHaveLength(1));

      // Assert
      const lines = (await downloads())[0]?.split('\r\n') ?? [];
      expect(lines).toHaveLength(3);
      expect(lines[0]).toMatch(/^Security group ID,Security group name,Direction,/);
      expect(lines[1]).toMatch(new RegExp(`^${GROUP_ID},.*,Inbound,.*sgr-0a,.*"web, public"$`));
      expect(lines[2]).toMatch(new RegExp(`^${GROUP_ID},.*,Outbound,.*sgr-0b,.*0\\.0\\.0\\.0/0`));
    });

    it('should report a failure to read the rules', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [SECURITY_GROUPS_API]: { body: { securityGroups: [createGroup()] } },
        [`${SECURITY_GROUPS_API}/rules`]: {
          status: 503,
          body: errorBody('EMULATOR_UNREACHABLE', 'The emulator does not answer'),
        },
      });
      renderApp(ec2Paths.securityGroups);
      await screen.findByRole('link', { name: GROUP_ID });

      // Act
      await user.click(screen.getByRole('button', { name: 'More export options' }));
      await user.click(await screen.findByRole('menuitem', { name: RULES_LABEL }));

      // Assert
      expect(
        await screen.findByText('Failed to export the security group rules'),
      ).toBeInTheDocument();
    });
  });
});
