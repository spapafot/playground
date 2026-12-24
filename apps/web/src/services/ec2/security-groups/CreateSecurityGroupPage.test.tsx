import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import { validateGroupDescription, validateGroupName } from './CreateSecurityGroupPage';
import { copySecurityGroupPath } from './security-group-paths';
import {
  createGroup,
  GROUP_ID,
  networkLookups,
  SECURITY_GROUPS_API,
  VPC_ID,
} from './security-group-test-data';

const NEW_GROUP_ID = 'sg-0000000000000000c';

function mockCreateApi(extra: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    ...networkLookups,
    [`POST ${SECURITY_GROUPS_API}`]: {
      status: 201,
      body: { securityGroup: { groupId: NEW_GROUP_ID } },
    },
    [`${SECURITY_GROUPS_API}/${NEW_GROUP_ID}`]: {
      body: { securityGroup: createGroup({ groupId: NEW_GROUP_ID, groupName: 'ssh-only' }) },
    },
    ...extra,
  });
}

describe('CreateSecurityGroupPage', () => {
  it('should create the group with an SSH rule and the default outbound rule', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi();
    renderApp(ec2Paths.createSecurityGroup);
    await screen.findByText(`${VPC_ID} (default)`);
    await user.type(screen.getByPlaceholderText('MyWebServerGroup'), 'ssh-only');
    await user.type(screen.getByPlaceholderText('Allows SSH access to developers'), 'SSH');
    await user.click(screen.getAllByRole('button', { name: 'Add rule' })[0] as HTMLElement);
    await user.click(screen.getByRole('button', { name: /Inbound rule 1 Type/ }));
    await user.click(await screen.findByRole('option', { name: 'SSH' }));
    await user.click(screen.getByRole('button', { name: /Inbound rule 1 Source type/ }));
    await user.click(await screen.findByRole('option', { name: 'Anywhere-IPv4' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Create security group' }));

    // Assert
    expect(
      await screen.findByText(
        `Security group (${NEW_GROUP_ID} | ssh-only) was created successfully`,
      ),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', SECURITY_GROUPS_API)).toEqual([
      {
        groupName: 'ssh-only',
        description: 'SSH',
        vpcId: VPC_ID,
        inboundRules: [{ ipProtocol: 'tcp', fromPort: 22, toPort: 22, cidrIpv4: '0.0.0.0/0' }],
        outboundRules: [{ ipProtocol: '-1', fromPort: null, toPort: null, cidrIpv4: '0.0.0.0/0' }],
        tags: [],
      },
    ]);
  });

  it('should show a refusal in the form, next to its button', async () => {
    // Arrange
    const user = userEvent.setup();
    mockCreateApi({
      [`POST ${SECURITY_GROUPS_API}`]: {
        status: 409,
        body: errorBody('InvalidGroup.Duplicate', 'The security group already exists.'),
      },
    });
    renderApp(ec2Paths.createSecurityGroup);
    await screen.findByText(`${VPC_ID} (default)`);
    await user.type(screen.getByPlaceholderText('MyWebServerGroup'), 'ssh-only');
    await user.type(screen.getByPlaceholderText('Allows SSH access to developers'), 'SSH');

    // Act
    const submit = screen.getByRole('button', { name: 'Create security group' });
    await user.click(submit);

    // Assert
    const message = await screen.findByText('The security group already exists.');
    expect(submit.closest('form')).toContainElement(message);
  });

  it('should refuse a name that starts with sg-', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi();
    renderApp(ec2Paths.createSecurityGroup);
    await user.type(await screen.findByPlaceholderText('MyWebServerGroup'), 'sg-web');
    await user.type(screen.getByPlaceholderText('Allows SSH access to developers'), 'Web');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create security group' }));

    // Assert
    expect(await screen.findByText("Names can't start with sg-.")).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', SECURITY_GROUPS_API)).toEqual([]);
  });

  it('should refuse a name and a description with characters that EC2 does not take', () => {
    const allowed = 'a-z, A-Z, 0-9, spaces and ._-:/()#,@[]+=&;{}!$*';

    expect(validateGroupName("Bob's web")).toBe(`Names can include only ${allowed}.`);
    expect(validateGroupDescription('Web "front"')).toBe(
      `Descriptions can include only ${allowed}.`,
    );
    expect(validateGroupDescription('Web & API (front) [1]')).toBeUndefined();
  });

  it('should copy the description and rules of a group without their rule IDs', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi({
      [`${SECURITY_GROUPS_API}/${GROUP_ID}`]: { body: { securityGroup: createGroup() } },
    });
    renderApp(copySecurityGroupPath(GROUP_ID));
    expect(await screen.findByDisplayValue('Web servers')).toBeInTheDocument();
    await user.type(screen.getByPlaceholderText('MyWebServerGroup'), 'ssh-only');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create security group' }));

    // Assert
    await screen.findByText(`Security group (${NEW_GROUP_ID} | ssh-only) was created successfully`);
    const [body] = getRequestBodies(fetchMock, 'POST', SECURITY_GROUPS_API) as Array<{
      inboundRules: unknown[];
      outboundRules: unknown[];
    }>;
    expect(body?.inboundRules).toEqual([
      { ipProtocol: 'tcp', fromPort: 22, toPort: 22, cidrIpv4: '10.0.0.0/8' },
      { ipProtocol: '-1', fromPort: null, toPort: null, referencedGroupId: 'sg-0000000000000000b' },
    ]);
    expect(body?.outboundRules).toEqual([
      { ipProtocol: '-1', fromPort: null, toPort: null, cidrIpv4: '0.0.0.0/0' },
    ]);
  });
});
