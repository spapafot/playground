import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import {
  ALB_ARN,
  createInstanceOption,
  createTargetGroup,
  INSTANCE_ID,
  loadBalancingUrls,
  networkLookups,
  VPC_ID,
} from '../load-balancers/load-balancing-test-data';

const TARGETS = [
  {
    id: INSTANCE_ID,
    port: 80,
    availabilityZone: null,
    state: 'healthy',
    reason: null,
    description: null,
  },
  {
    id: 'i-00000000000000024',
    port: 80,
    availabilityZone: null,
    state: 'draining',
    reason: 'Target.DeregistrationInProgress',
    description: 'Target deregistration is in progress',
  },
];

describe('TargetGroupListPage', () => {
  it('should list target groups with the names of their load balancers', async () => {
    // Arrange
    mockApi({
      [loadBalancingUrls.targetGroups]: {
        body: {
          targetGroups: [
            createTargetGroup({
              loadBalancers: [{ arn: ALB_ARN, name: 'web', type: 'application' }],
            }),
            createTargetGroup({ name: 'spare', arn: `${ALB_ARN}-spare` }),
          ],
        },
      },
    });

    // Act
    renderApp(ec2Paths.targetGroups);

    // Assert
    const row = (await screen.findByRole('link', { name: 'web-tg' })).closest('tr');
    expect(within(row as HTMLElement).getByRole('link', { name: 'web' })).toHaveAttribute(
      'href',
      ec2Paths.loadBalancer('web'),
    );
    expect(screen.getByText('None associated')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /Target groups/ })).toHaveTextContent(
      '(2)',
    );
  });

  it('should delete the selected target group', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi({
      [loadBalancingUrls.targetGroups]: () => ({
        body: { targetGroups: isDeleted ? [] : [createTargetGroup()] },
      }),
      [loadBalancingUrls.targetGroup('web-tg', '/targets')]: { body: { targets: [] } },
      [`DELETE ${loadBalancingUrls.targetGroup('web-tg')}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(ec2Paths.targetGroups);
    await user.click(await screen.findByRole('checkbox', { name: 'Select web-tg' }));
    await user.click(screen.getByRole('button', { name: 'Actions for target groups' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Delete target group' }));

    // Act
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Successfully deleted target group web-tg')).toBeInTheDocument();
  });

  it('should show the error when a listener still uses the group', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [loadBalancingUrls.targetGroups]: { body: { targetGroups: [createTargetGroup()] } },
      [`DELETE ${loadBalancingUrls.targetGroup('web-tg')}`]: {
        status: 409,
        body: errorBody('CONFLICT', 'Target group is currently in use by a listener or a rule'),
      },
      [loadBalancingUrls.targetGroup('web-tg', '/targets')]: { body: { targets: [] } },
    });
    renderApp(ec2Paths.targetGroups);
    await user.click(await screen.findByRole('checkbox', { name: 'Select web-tg' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions for target groups' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    await user.click(
      within(screen.getByRole('dialog', { name: 'Delete target group' })).getByRole('button', {
        name: 'Delete',
      }),
    );

    // Assert
    expect(
      await screen.findByText('Target group is currently in use by a listener or a rule'),
    ).toBeInTheDocument();
  });
});

describe('CreateTargetGroupPage', () => {
  it('should create an instance target group with a pending target', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...networkLookups,
      [loadBalancingUrls.instances]: { body: { instances: [createInstanceOption()] } },
      [`POST ${loadBalancingUrls.targetGroups}`]: {
        status: 201,
        body: { targetGroup: createTargetGroup() },
      },
      [loadBalancingUrls.targetGroup('web-tg')]: { body: { targetGroup: createTargetGroup() } },
      [loadBalancingUrls.targetGroup('web-tg', '/targets')]: { body: { targets: [] } },
    });
    renderApp(ec2Paths.createTargetGroup);
    await user.type(await screen.findByLabelText('Target group name'), 'web-tg');
    await screen.findByText(`${VPC_ID} (default)`);
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('checkbox', { name: `Select ${INSTANCE_ID}` }));
    await user.clear(screen.getByLabelText('Ports for the selected instances'));
    await user.type(screen.getByLabelText('Ports for the selected instances'), '8080');
    await user.click(screen.getByRole('button', { name: 'Include as pending below' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create target group' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', loadBalancingUrls.targetGroups)).toEqual([
        {
          name: 'web-tg',
          targetType: 'instance',
          protocol: 'HTTP',
          port: 80,
          protocolVersion: 'HTTP1',
          ipAddressType: 'ipv4',
          vpcId: VPC_ID,
          healthCheck: {
            protocol: 'HTTP',
            port: 'traffic-port',
            path: '/',
            healthyThreshold: 5,
            unhealthyThreshold: 2,
            timeout: 5,
            interval: 30,
            successCodes: '200',
          },
          tags: [],
          targets: [{ id: INSTANCE_ID, port: 8080 }],
        },
      ]),
    );
    expect(
      await screen.findByText('Successfully created target group: web-tg'),
    ).toBeInTheDocument();
  });

  it('should stay on step 1 until the name is valid', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ ...networkLookups });
    renderApp(ec2Paths.createTargetGroup);
    await user.type(await screen.findByLabelText('Target group name'), '-bad');

    // Act
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Assert
    expect(
      await screen.findByText(
        "Use only a-z, A-Z, 0-9 and hyphens, and don't begin or end with a hyphen.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText('Available instances')).not.toBeInTheDocument();
  });
});

describe('TargetGroupDetailPage', () => {
  function mockDetailApi() {
    return mockApi({
      ...networkLookups,
      [loadBalancingUrls.targetGroup('web-tg')]: { body: { targetGroup: createTargetGroup() } },
      [loadBalancingUrls.targetGroup('web-tg', '/targets')]: { body: { targets: TARGETS } },
      [loadBalancingUrls.instances]: { body: { instances: [createInstanceOption()] } },
      [`POST ${loadBalancingUrls.targetGroup('web-tg', '/targets/deregister')}`]: { status: 204 },
    });
  }

  it('should show the target health and the counts', async () => {
    // Arrange
    mockDetailApi();

    // Act
    renderApp(ec2Paths.targetGroup('web-tg'));

    // Assert
    expect(await screen.findByText('Target deregistration is in progress')).toBeInTheDocument();
    expect(screen.getAllByText('Healthy')).toHaveLength(2);
    expect(screen.getByText('web-1')).toBeInTheDocument();
    // The count label and the status of the draining target
    expect(screen.getAllByText('Draining')).toHaveLength(2);
  });

  it('should deregister the selected targets with their ports', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailApi();
    renderApp(ec2Paths.targetGroup('web-tg'));
    await user.click(await screen.findByRole('checkbox', { name: `Select ${INSTANCE_ID}` }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Deregister' }));

    // Assert
    await waitFor(() =>
      expect(
        getRequestBodies(
          fetchMock,
          'POST',
          loadBalancingUrls.targetGroup('web-tg', '/targets/deregister'),
        ),
      ).toEqual([{ targets: [{ id: INSTANCE_ID, port: 80 }] }]),
    );
  });
});
