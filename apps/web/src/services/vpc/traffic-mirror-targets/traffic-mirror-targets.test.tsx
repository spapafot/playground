import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, lateRoute, mockApi, renderApp } from '../../../test/test-utils';
import {
  INTERFACES_API,
  mirrorTarget,
  MONITOR_ID,
  networkInterface,
  TARGET_ID,
  TARGETS_API,
} from '../traffic-mirror-sessions/traffic-mirror-test-data';

const TARGET_API = `${TARGETS_API}/${TARGET_ID}`;
const LIST_PATH = '/vpc/traffic-mirror-targets';
const LOAD_BALANCER_ARN =
  'arn:aws:elasticloadbalancing:us-east-1:000000000000:loadbalancer/net/capture/0a1b';

describe('Traffic mirror targets list', () => {
  it('should link every kind of target to its own page', async () => {
    // Arrange
    mockApi({
      [TARGETS_API]: {
        body: {
          trafficMirrorTargets: [
            mirrorTarget(),
            mirrorTarget({
              trafficMirrorTargetId: 'tmt-0bbb',
              targetType: 'network-load-balancer',
              resourceId: LOAD_BALANCER_ARN,
            }),
            mirrorTarget({
              trafficMirrorTargetId: 'tmt-0ccc',
              targetType: 'gateway-load-balancer-endpoint',
              resourceId: 'vpce-0aaa',
            }),
          ],
        },
      },
    });

    // Act
    renderApp(LIST_PATH);

    // Assert
    expect(await screen.findByRole('link', { name: MONITOR_ID })).toHaveAttribute(
      'href',
      `/ec2/network-interfaces/${MONITOR_ID}`,
    );
    expect(screen.getByRole('link', { name: 'capture' })).toHaveAttribute(
      'href',
      '/ec2/load-balancers/capture',
    );
    expect(screen.getByRole('link', { name: 'vpce-0aaa' })).toHaveAttribute(
      'href',
      '/vpc/endpoints/vpce-0aaa',
    );
    expect(screen.getByRole('cell', { name: 'Network Load Balancer' })).toBeInTheDocument();
  });

  it('should delete a target and keep the message', async () => {
    // Arrange
    const user = userEvent.setup();
    let targets = [mirrorTarget()];
    mockApi({
      [TARGETS_API]: () => ({ body: { trafficMirrorTargets: targets } }),
      [`DELETE ${TARGET_API}`]: () => {
        targets = [];
        return { status: 204 };
      },
      '/api/services': lateRoute({ body: { services: [] } }),
    });
    renderApp(LIST_PATH);

    // Act
    await user.click(await screen.findByRole('radio', { name: `Select ${TARGET_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete traffic mirror target' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByRole('textbox'), 'delete');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('No traffic mirror targets')).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`${TARGET_ID}.*deleted`))).toBeInTheDocument();
  });
});

describe('Create traffic mirror target', () => {
  it('should ask again for a target after the type changed, then create it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [INTERFACES_API]: {
        body: {
          networkInterfaces: [
            networkInterface(MONITOR_ID),
            networkInterface('eni-0ccc', { interfaceType: 'nat_gateway' }),
          ],
        },
      },
      '/api/vpc/endpoint-services/load-balancers': {
        body: {
          loadBalancers: [
            {
              loadBalancerArn: LOAD_BALANCER_ARN,
              name: 'capture',
              type: 'network',
              vpcId: 'vpc-0aaa',
            },
            {
              loadBalancerArn: LOAD_BALANCER_ARN.replace('net/capture', 'gwy/inspect'),
              name: 'inspect',
              type: 'gateway',
              vpcId: 'vpc-0aaa',
            },
          ],
        },
      },
      [`POST ${TARGETS_API}`]: { status: 201, body: { trafficMirrorTarget: mirrorTarget() } },
      [TARGET_API]: { body: { trafficMirrorTarget: mirrorTarget() } },
    });
    renderApp(`${LIST_PATH}/create`);
    const createButton = await screen.findByRole('button', {
      name: 'Create traffic mirror target',
    });

    // Act
    await user.click(await screen.findByRole('button', { name: /^Target Select/ }));
    expect(screen.queryByRole('option', { name: /eni-0ccc/ })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: new RegExp(MONITOR_ID) }));
    await user.click(screen.getByRole('radio', { name: 'Network Load Balancer' }));
    await user.click(createButton);
    expect(await screen.findByText('Select a target.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Target Select/ }));
    expect(screen.queryByRole('option', { name: /inspect/ })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: /capture/ }));
    await user.click(createButton);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: TARGET_ID })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', TARGETS_API)).toEqual([
      { targetType: 'network-load-balancer', resourceId: LOAD_BALANCER_ARN, tags: [] },
    ]);
  });
});
