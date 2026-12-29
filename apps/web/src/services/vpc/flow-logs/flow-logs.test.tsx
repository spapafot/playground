import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  lateRoute,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import { NETWORK_MOCKS, SUBNET_ID, VPC_ID } from '../subnets/subnet-test-data';
import {
  ATTACHMENTS_API,
  transitGateway,
  TRANSIT_GATEWAY_ID,
  TRANSIT_GATEWAYS_API,
} from '../transit-gateways/transit-gateway-test-data';
import type { FlowLogSummary } from './flow-logs-api';

const FLOW_LOGS_API = '/api/vpc/flow-logs';
const VPC_FLOW_LOGS_API = `${FLOW_LOGS_API}?resourceId=${VPC_ID}`;
const FLOW_LOG_ID = 'fl-0aaa';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/flow-logs';
const CREATE_PATH = `/vpc/flow-logs/create?resourceIds=${VPC_ID}`;

function flowLog(overrides: Partial<FlowLogSummary> = {}): FlowLogSummary {
  return {
    flowLogId: FLOW_LOG_ID,
    name: 'all-traffic',
    resourceId: VPC_ID,
    trafficType: 'ALL',
    destinationType: 'cloud-watch-logs',
    destination: '/vpc/flow',
    roleArn: ROLE_ARN,
    maxAggregationInterval: 60,
    logFormat: '${version}',
    fileFormat: null,
    status: 'ACTIVE',
    deliveryStatus: 'SUCCESS',
    deliveryError: null,
    createdAt: '2026-12-22T10:00:00.000Z',
    tags: [],
    ...overrides,
  };
}

const MOCKS = {
  ...NETWORK_MOCKS,
  [VPC_FLOW_LOGS_API]: { body: { flowLogs: [flowLog()] } },
  '/api/ec2/network/subnets': {
    body: {
      subnets: [
        { subnetId: SUBNET_ID, name: 'app-a', state: 'available' },
        { subnetId: 'subnet-0two', name: null, state: 'available' },
      ],
    },
  },
  '/api/cloudwatch/log-groups': { body: { logGroups: [{ name: '/vpc/existing' }] } },
  '/api/vpc/service-roles': {
    body: {
      roles: [
        {
          name: 'flow-logs',
          arn: ROLE_ARN,
          servicePrincipals: ['vpc-flow-logs.amazonaws.com'],
          createdAt: null,
        },
      ],
    },
  },
  '/api/s3/buckets': { body: { buckets: [{ name: 'traffic', region: 'us-east-1' }] } },
};

describe('Flow logs tab', () => {
  it('should link the log group and the role of a flow log', async () => {
    // Arrange
    mockApi(MOCKS);

    // Act
    renderApp(`/vpc/vpcs/${VPC_ID}?tab=flow-logs`);

    // Assert
    const row = (await screen.findByText(FLOW_LOG_ID)).closest('tr')!;
    expect(within(row).getByRole('link', { name: '/vpc/flow' })).toHaveAttribute(
      'href',
      '/cloudwatch/log-groups/%2Fvpc%2Fflow',
    );
    expect(within(row).getByRole('link', { name: 'flow-logs' })).toBeInTheDocument();
    expect(within(row).getByText('1 minute')).toBeInTheDocument();
    expect(within(row).getByText('Active')).toBeInTheDocument();
  });

  it('should show the file format of a flow log that was made elsewhere', async () => {
    // Arrange
    const destination = { destinationType: 's3', destination: 'arn:aws:s3:::traffic' };
    mockApi({
      ...MOCKS,
      [VPC_FLOW_LOGS_API]: {
        body: {
          flowLogs: [
            flowLog({ ...destination, flowLogId: 'fl-0text', fileFormat: 'plain-text' }),
            flowLog({ ...destination, flowLogId: 'fl-0parquet', fileFormat: 'parquet' }),
          ],
        },
      },
    });

    // Act
    renderApp(`/vpc/vpcs/${VPC_ID}?tab=flow-logs`);

    // Assert
    const parquetRow = (await screen.findByText('fl-0parquet')).closest('tr')!;
    const textRow = screen.getByText('fl-0text').closest('tr')!;
    expect(within(parquetRow).getByText('Parquet')).toBeInTheDocument();
    expect(within(textRow).getByText('Text')).toBeInTheDocument();
  });

  it('should keep the success message when the tab drops the deleted flow log', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi({
      ...MOCKS,
      [VPC_FLOW_LOGS_API]: () => ({ body: { flowLogs: isDeleted ? [] : [flowLog()] } }),
      [`DELETE ${FLOW_LOGS_API}/${FLOW_LOG_ID}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
      '/api/services': lateRoute({ body: { services: [] } }),
    });
    renderApp(`/vpc/vpcs/${VPC_ID}?tab=flow-logs`);
    await user.click(await screen.findByRole('radio', { name: `Select ${FLOW_LOG_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Flow log actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete flow log' }));
    const dialog = await screen.findByRole('dialog');

    // Act
    await user.type(within(dialog).getByPlaceholderText('delete'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(`Flow log ${FLOW_LOG_ID} was deleted.`)).toBeInTheDocument();
    expect(await screen.findByText('No flow logs')).toBeInTheDocument();
  });
});

describe('Create flow log', () => {
  it('should drop a flow log that was deleted elsewhere after its delete failed', async () => {
    // Arrange
    const user = userEvent.setup();
    let isGone = false;
    mockApi({
      ...MOCKS,
      [VPC_FLOW_LOGS_API]: () => ({ body: { flowLogs: isGone ? [] : [flowLog()] } }),
      [`DELETE ${FLOW_LOGS_API}/${FLOW_LOG_ID}`]: () => {
        isGone = true;
        return { status: 404, body: errorBody('InvalidFlowLogId.NotFound', 'It is not there.') };
      },
    });
    renderApp(`/vpc/vpcs/${VPC_ID}?tab=flow-logs`);
    await user.click(await screen.findByRole('radio', { name: `Select ${FLOW_LOG_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Flow log actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete flow log' }));
    const dialog = await screen.findByRole('dialog');

    // Act
    await user.type(within(dialog).getByPlaceholderText('delete'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('No flow logs')).toBeInTheDocument();
    expect(screen.getByText('It is not there.')).toBeInTheDocument();
  });

  it('should ask for a log group before it sends anything', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(MOCKS);
    renderApp(CREATE_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create flow log' }));

    // Assert
    expect(await screen.findByText('Choose a log group or enter a name.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', FLOW_LOGS_API)).toEqual([]);
  });

  it('should create a flow log with an existing role and return to the tab', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...MOCKS,
      [`POST ${FLOW_LOGS_API}`]: { status: 201, body: { flowLogIds: [FLOW_LOG_ID] } },
    });
    renderApp(CREATE_PATH);

    // Act
    await user.type(
      await screen.findByRole('combobox', { name: /^Destination log group/ }),
      '/vpc/new',
    );
    await user.click(screen.getByRole('radio', { name: 'Use an existing service role' }));
    await user.click(await screen.findByRole('button', { name: /^Service role/ }));
    await user.click(await screen.findByRole('option', { name: /flow-logs/ }));
    await user.click(screen.getByRole('radio', { name: 'Reject' }));
    await user.click(screen.getByRole('button', { name: 'Create flow log' }));

    // Assert
    expect(await screen.findByText(`Flow log ${FLOW_LOG_ID} was created.`)).toBeInTheDocument();
    expect(await screen.findByRole('tab', { name: 'Flow logs' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(getRequestBodies(fetchMock, 'POST', FLOW_LOGS_API)).toEqual([
      {
        resourceIds: [VPC_ID],
        trafficType: 'REJECT',
        maxAggregationInterval: 600,
        destination: {
          type: 'cloud-watch-logs',
          logGroupName: '/vpc/new',
          role: { roleArn: ROLE_ARN },
        },
        tags: [],
      },
    ]);
  });

  it('should create one flow log per subnet with Parquet files in an S3 bucket', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...MOCKS,
      '/api/vpc/subnets': { body: { subnets: [] } },
      [`POST ${FLOW_LOGS_API}`]: { status: 201, body: { flowLogIds: ['fl-0a', 'fl-0b'] } },
    });
    renderApp(`/vpc/flow-logs/create?resourceIds=${SUBNET_ID},subnet-0two`);

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Send to an Amazon S3 bucket' }));
    await user.click(await screen.findByRole('combobox', { name: /^S3 bucket ARN/ }));
    await user.click(await screen.findByRole('option', { name: 'arn:aws:s3:::traffic' }));
    expect(screen.getByRole('radio', { name: 'Text' })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: 'Parquet' }));
    await user.click(screen.getByRole('button', { name: 'Create flow log' }));

    // Assert
    expect(await screen.findByText('2 flow logs were created.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', FLOW_LOGS_API)).toMatchObject([
      {
        resourceIds: [SUBNET_ID, 'subnet-0two'],
        destination: { type: 's3', bucketArn: 'arn:aws:s3:::traffic', fileFormat: 'parquet' },
      },
    ]);
  });

  it('should create a flow log for a transit gateway without a filter', async () => {
    // Arrange
    const user = userEvent.setup();
    const flowLogsApi = `${FLOW_LOGS_API}?resourceId=${TRANSIT_GATEWAY_ID}`;
    const gatewayFlowLog = flowLog({ resourceId: TRANSIT_GATEWAY_ID, trafficType: null });
    const fetchMock = mockApi({
      ...MOCKS,
      [TRANSIT_GATEWAYS_API]: { body: { transitGateways: [transitGateway()] } },
      [`${TRANSIT_GATEWAYS_API}/${TRANSIT_GATEWAY_ID}`]: {
        body: { transitGateway: transitGateway() },
      },
      [ATTACHMENTS_API]: { body: { transitGatewayAttachments: [] } },
      [flowLogsApi]: { body: { flowLogs: [gatewayFlowLog] } },
      [`POST ${FLOW_LOGS_API}`]: { status: 201, body: { flowLogIds: [FLOW_LOG_ID] } },
    });
    renderApp(`/vpc/transit-gateways/${TRANSIT_GATEWAY_ID}?tab=flow-logs`);
    await screen.findByText(FLOW_LOG_ID);
    expect(screen.queryByRole('columnheader', { name: /^Filter/ })).not.toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Create flow log' }));
    await user.type(
      await screen.findByRole('combobox', { name: /^Destination log group/ }),
      '/tgw',
    );
    expect(screen.queryByRole('radio', { name: 'Accept' })).not.toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: '10 minutes' })).not.toBeInTheDocument();
    expect(screen.getByText(/\$\{tgw-attachment-id\}/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create flow log' }));

    // Assert
    expect(await screen.findByText(`Flow log ${FLOW_LOG_ID} was created.`)).toBeInTheDocument();
    const [body] = getRequestBodies(fetchMock, 'POST', FLOW_LOGS_API);
    expect(body).toMatchObject({ resourceIds: [TRANSIT_GATEWAY_ID], maxAggregationInterval: 60 });
    expect(body).toHaveProperty('logFormat', expect.stringContaining('${tgw-id}'));
    expect(body).not.toHaveProperty('trafficType');
  });

  it('should keep the form open with the message when the create fails', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...MOCKS,
      [`POST ${FLOW_LOGS_API}`]: {
        status: 400,
        body: errorBody('FlowLogAlreadyExists', 'There is an existing Flow Log'),
      },
    });
    renderApp(CREATE_PATH);

    // Act
    await user.type(
      await screen.findByRole('combobox', { name: /^Destination log group/ }),
      '/vpc/new',
    );
    await user.click(screen.getByRole('button', { name: 'Create flow log' }));

    // Assert
    expect(await screen.findByText('There is an existing Flow Log')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Create flow log');
  });

  it.each(['/vpc/flow-logs/create', '/vpc/flow-logs/create?resourceIds=vpc-0gone'])(
    'should show the not-found state for %s',
    async (path) => {
      // Arrange
      mockApi(MOCKS);

      // Act
      renderApp(path);

      // Assert
      expect(await screen.findByText('Resource not found')).toBeInTheDocument();
    },
  );
});
