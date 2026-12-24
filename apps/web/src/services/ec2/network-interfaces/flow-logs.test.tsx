import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import type { FlowLogSummary } from '../../vpc/flow-logs/flow-logs-api';
import { vpcPaths } from '../../vpc/vpc-paths';
import { ec2Paths } from '../ec2-paths';
import { createNetworkInterface } from './network-interfaces-test-data';

const INTERFACES_API = '/api/ec2/network-interfaces';
const FLOW_LOGS_API = '/api/vpc/flow-logs';
const ENI_ID = 'eni-0000000000000000a';
const OTHER_ENI_ID = 'eni-0000000000000000b';
const FLOW_LOG_ID = 'fl-0aaa';
const BUCKET_ARN = 'arn:aws:s3:::traffic';
const ENI_FLOW_LOGS_API = `${FLOW_LOGS_API}?resourceId=${ENI_ID}`;

const FLOW_LOG: FlowLogSummary = {
  flowLogId: FLOW_LOG_ID,
  name: null,
  resourceId: ENI_ID,
  trafficType: 'ALL',
  destinationType: 's3',
  destination: BUCKET_ARN,
  roleArn: null,
  maxAggregationInterval: 600,
  logFormat: '${version}',
  fileFormat: 'plain-text',
  status: 'ACTIVE',
  deliveryStatus: null,
  deliveryError: null,
  createdAt: '2026-12-22T10:00:00.000Z',
  tags: [],
};

const NETWORK_INTERFACE = createNetworkInterface({
  networkInterfaceId: ENI_ID,
  name: 'web',
  tags: [{ key: 'Name', value: 'web' }],
});

const MOCKS = {
  [INTERFACES_API]: {
    body: {
      networkInterfaces: [
        NETWORK_INTERFACE,
        createNetworkInterface({ networkInterfaceId: OTHER_ENI_ID, status: 'in-use' }),
      ],
    },
  },
  [`${INTERFACES_API}/${ENI_ID}`]: { body: { networkInterface: NETWORK_INTERFACE } },
  [ENI_FLOW_LOGS_API]: { body: { flowLogs: [FLOW_LOG] } },
  '/api/ec2/network/vpcs': { body: { vpcs: [] } },
  '/api/ec2/network/subnets': { body: { subnets: [] } },
  '/api/cloudwatch/log-groups': { body: { logGroups: [] } },
  '/api/vpc/service-roles': { body: { roles: [] } },
  '/api/s3/buckets': { body: { buckets: [{ name: 'traffic', region: 'us-east-1' }] } },
};

async function openMenuItem(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(screen.getByRole('button', { name: 'Actions' }));
  await user.click(await screen.findByRole('menuitem', { name }));
}

describe('Flow logs of a network interface', () => {
  it('should list the flow logs of the interface in its first tab', async () => {
    // Arrange
    mockApi(MOCKS);

    // Act
    renderApp(ec2Paths.networkInterface(ENI_ID));

    // Assert
    const row = within((await screen.findByText(FLOW_LOG_ID)).closest('tr')!);
    expect(row.getByRole('link', { name: BUCKET_ARN })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Flow logs' })).toHaveAttribute('aria-selected', 'true');
  });

  it('should keep the tags in a tab of their own', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(MOCKS);
    renderApp(ec2Paths.networkInterface(ENI_ID));

    // Act
    await user.click(await screen.findByRole('tab', { name: 'Tags' }));

    // Assert
    expect(await screen.findByRole('button', { name: 'Manage tags' })).toBeInTheDocument();
  });

  it('should create a flow log from the Actions menu and show it in the tab', async () => {
    // Arrange
    const user = userEvent.setup();
    let isCreated = false;
    const fetchMock = mockApi({
      ...MOCKS,
      [ENI_FLOW_LOGS_API]: () => ({ body: { flowLogs: isCreated ? [FLOW_LOG] : [] } }),
      [`POST ${FLOW_LOGS_API}`]: () => {
        isCreated = true;
        return { status: 201, body: { flowLogIds: [FLOW_LOG_ID] } };
      },
    });
    renderApp(ec2Paths.networkInterface(ENI_ID));
    expect(await screen.findByText('No flow logs')).toBeInTheDocument();

    // Act
    await openMenuItem(user, 'Create flow log');
    const resources = await screen.findByRole('table', { name: /Selected resources/ });
    expect(within(resources).getByText(ENI_ID)).toBeInTheDocument();
    expect(within(resources).getByText('Available')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Send to an Amazon S3 bucket' }));
    await user.click(await screen.findByRole('combobox', { name: /^S3 bucket ARN/ }));
    await user.click(await screen.findByRole('option', { name: BUCKET_ARN }));
    await user.click(screen.getByRole('button', { name: 'Create flow log' }));

    // Assert
    expect(await screen.findByText(`Flow log ${FLOW_LOG_ID} was created.`)).toBeInTheDocument();
    expect(await screen.findByRole('radio', { name: `Select ${FLOW_LOG_ID}` })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(ENI_ID);
    expect(getRequestBodies(fetchMock, 'POST', FLOW_LOGS_API)).toMatchObject([
      { resourceIds: [ENI_ID], destination: { type: 's3', bucketArn: BUCKET_ARN } },
    ]);
  });

  it('should go back to the interface when the form is cancelled', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(MOCKS);
    renderApp(vpcPaths.createFlowLog([ENI_ID]));
    const crumbs = within(await screen.findByRole('navigation', { name: 'Breadcrumbs' }));
    expect(crumbs.getByRole('link', { name: 'Network interfaces' })).toHaveAttribute(
      'href',
      ec2Paths.networkInterfaces,
    );
    expect(crumbs.getByRole('link', { name: ENI_ID })).toHaveAttribute(
      'href',
      ec2Paths.networkInterface(ENI_ID),
    );

    // Act
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));

    // Assert
    expect(await screen.findByRole('tab', { name: 'Flow logs' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(ENI_ID);
  });

  it('should take several selected interfaces of the list and return to it', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(MOCKS);
    renderApp(ec2Paths.networkInterfaces);
    await user.click(await screen.findByRole('checkbox', { name: `Select ${ENI_ID}` }));
    await user.click(screen.getByRole('checkbox', { name: `Select ${OTHER_ENI_ID}` }));

    // Act
    await openMenuItem(user, 'Create flow log');
    const resources = await screen.findByRole('table', { name: /Selected resources/ });

    // Assert
    expect(within(resources).getByText(ENI_ID)).toBeInTheDocument();
    expect(within(resources).getByText(OTHER_ENI_ID)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(
      'Network interfaces',
    );
  });

  it('should lead back to the interfaces when the interface is gone', async () => {
    // Arrange
    mockApi(MOCKS);

    // Act
    renderApp(vpcPaths.createFlowLog(['eni-0gone']));

    // Assert
    expect(await screen.findByText('Resource not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Network interfaces' })).toHaveAttribute(
      'href',
      ec2Paths.networkInterfaces,
    );
  });
});
