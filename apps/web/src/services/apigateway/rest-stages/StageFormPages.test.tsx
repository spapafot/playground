import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createRestApiDetail, createRestStage } from '../apigateway-test-data';
import {
  createAccount,
  createDeployment,
  createRestStageDetail,
  LOGS_ROLE_ARN,
} from './rest-stages-test-data';
import type { RestStageDetail } from './rest-stages-types';

const restApi = createRestApiDetail();
const STAGES_PATH = `/apigateway/apis/rest/${restApi.id}/stages`;
const API_PATH = `/api/apigateway/rest-apis/${restApi.id}`;
const STAGE_API_PATH = `${API_PATH}/stages/prod`;
const prodDetail = createRestStageDetail({ name: 'prod', variables: { color: 'blue' } });

function mockStageApi(
  detail: RestStageDetail = prodDetail,
  cloudwatchRoleArn: string | null = null,
) {
  return mockApi({
    [API_PATH]: { body: { restApi } },
    [`${API_PATH}/stages`]: { body: { stages: [createRestStage({ name: 'prod' })] } },
    [STAGE_API_PATH]: { body: { stage: detail } },
    '/api/apigateway/account': { body: { account: createAccount({ cloudwatchRoleArn }) } },
    [`${API_PATH}/deployments`]: {
      body: { deployments: [createDeployment({ id: 'dep001', description: 'First' })] },
    },
    [`PUT ${STAGE_API_PATH}/settings`]: { body: { stage: detail } },
    [`PUT ${STAGE_API_PATH}/variables`]: { body: { stage: detail } },
    [`PUT ${STAGE_API_PATH}/canary`]: { body: { stage: detail } },
    [`POST ${API_PATH}/stages`]: { status: 201, body: { stage: detail } },
    '/api/apigateway/client-certificates': {
      body: {
        clientCertificates: [
          {
            id: 'cert01',
            description: 'Backend trust',
            createdDate: '2026-12-19T08:00:00.000Z',
            expirationDate: '2027-12-19T08:00:00.000Z',
            tags: {},
          },
        ],
      },
    },
  });
}

describe('EditStagePage', () => {
  it('should start throttling from the account limits and save the settings', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockStageApi();
    renderApp(`${STAGES_PATH}/prod/edit`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Edit stage prod' })).toBeVisible();
    expect(screen.getByRole('spinbutton', { name: 'Rate' })).toHaveValue(10000);

    // Act
    await user.type(screen.getByRole('textbox', { name: /^Stage description/ }), 'Live');
    await user.click(screen.getByRole('checkbox', { name: /^X-Ray tracing/ }));
    await user.click(screen.getByRole('checkbox', { name: /^Custom access logging/ }));
    await user.type(
      screen.getByRole('textbox', { name: 'Access log destination ARN' }),
      'arn:aws:logs:us-east-1:000000000000:log-group:access',
    );
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated stage prod.')).toBeInTheDocument();
    const [body] = getRequestBodies(fetchMock, 'PUT', `${STAGE_API_PATH}/settings`);
    expect(body).toMatchObject({
      description: 'Live',
      tracingEnabled: true,
      throttling: { enabled: true, rateLimit: 10000, burstLimit: 5000 },
      logging: { level: 'OFF', dataTrace: false, detailedMetrics: false },
      accessLog: { destinationArn: 'arn:aws:logs:us-east-1:000000000000:log-group:access' },
    });
    expect((body as { accessLog: { format: string } }).accessLog.format).toContain(
      '$context.requestId',
    );
  });

  it('should attach a client certificate to the stage', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockStageApi();
    renderApp(`${STAGES_PATH}/prod/edit`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Edit stage prod' })).toBeVisible();

    // Act
    await user.click(screen.getByRole('button', { name: /^Client certificate/ }));
    await user.click(await screen.findByRole('option', { name: /cert01/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated stage prod.')).toBeInTheDocument();
    const [body] = getRequestBodies(fetchMock, 'PUT', `${STAGE_API_PATH}/settings`);
    expect(body).toMatchObject({ clientCertificateId: 'cert01' });
  });

  it('should refuse CloudWatch logs while the account has no log role', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockStageApi();
    renderApp(`${STAGES_PATH}/prod/edit`);
    await screen.findByRole('heading', { level: 1, name: 'Edit stage prod' });
    expect(screen.getByRole('link', { name: 'Settings' })).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: /^CloudWatch logs/ }));
    await user.click(await screen.findByRole('option', { name: 'Errors and info logs' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('Set a CloudWatch Logs role in Settings to turn on CloudWatch logs.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${STAGE_API_PATH}/settings`)).toHaveLength(0);
  });

  it('should turn logging on and throttling off once the account has a log role', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockStageApi(prodDetail, LOGS_ROLE_ARN);
    renderApp(`${STAGES_PATH}/prod/edit`);
    await screen.findByRole('heading', { level: 1, name: 'Edit stage prod' });

    // Act
    await user.click(screen.getByRole('button', { name: /^CloudWatch logs/ }));
    await user.click(await screen.findByRole('option', { name: 'Errors only' }));
    await user.click(screen.getByRole('checkbox', { name: /^Data tracing/ }));
    await user.click(screen.getByRole('checkbox', { name: /^Enable throttling/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated stage prod.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${STAGE_API_PATH}/settings`)[0]).toMatchObject({
      logging: { level: 'ERROR', dataTrace: true },
      throttling: { enabled: false },
      accessLog: null,
    });
  });

  it('should show a not-found state for a stage that does not exist', async () => {
    // Arrange
    mockApi({ [API_PATH]: { body: { restApi } } });

    // Act
    renderApp(`${STAGES_PATH}/missing/edit`);

    // Assert
    expect(await screen.findByText('Stage not found')).toBeInTheDocument();
  });
});

describe('StageVariablesPage', () => {
  it('should refuse a value with characters API Gateway does not allow', async () => {
    // Arrange
    const fetchMock = mockStageApi();
    renderApp(`${STAGES_PATH}/prod/variables`);
    const value = await screen.findByRole('textbox', { name: 'Value 1' });

    // Act
    fireEvent.change(value, { target: { value: 'blue!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText(
        'Values can contain only letters, numbers, spaces and the characters - . _ ~ : / ? # & = ,',
      ),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${STAGE_API_PATH}/variables`)).toHaveLength(0);
  });

  it('should save the variables and return to their tab', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockStageApi();
    renderApp(`${STAGES_PATH}/prod/variables`);
    await screen.findByRole('textbox', { name: 'Name 1' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Add stage variable' }));
    await user.type(screen.getByRole('textbox', { name: 'Name 2' }), 'size');
    await user.type(screen.getByRole('textbox', { name: 'Value 2' }), 'large');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('Successfully updated the variables of stage prod.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${STAGE_API_PATH}/variables`)).toEqual([
      { variables: { color: 'blue', size: 'large' } },
    ]);
    expect(await screen.findByRole('table', { name: 'Stage variables' })).toBeInTheDocument();
  });
});

describe('CanaryFormPage', () => {
  it('should create a canary with its share and overrides', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockStageApi();
    renderApp(`${STAGES_PATH}/prod/canary`);
    const percent = await screen.findByRole('spinbutton', { name: 'Requests to the canary' });

    // Act
    await user.clear(percent);
    await user.type(percent, '25');
    await user.click(screen.getByRole('button', { name: 'Add override' }));
    await user.type(screen.getByRole('textbox', { name: 'Name 1' }), 'color');
    await user.type(screen.getByRole('textbox', { name: 'Value 1' }), 'red');
    await user.click(screen.getByRole('button', { name: 'Create canary' }));

    // Assert
    expect(
      await screen.findByText('Successfully created a canary for stage prod.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${STAGE_API_PATH}/canary`)).toEqual([
      { percentTraffic: 25, stageVariableOverrides: { color: 'red' }, useStageCache: false },
    ]);
  });

  it('should refuse a share above 100 percent', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockStageApi();
    renderApp(`${STAGES_PATH}/prod/canary`);
    const percent = await screen.findByRole('spinbutton', { name: 'Requests to the canary' });

    // Act
    await user.clear(percent);
    await user.type(percent, '120');
    await user.click(screen.getByRole('button', { name: 'Create canary' }));

    // Assert
    expect(await screen.findByText('Enter a percentage from 0 to 100.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${STAGE_API_PATH}/canary`)).toHaveLength(0);
  });
});

describe('CreateStagePage', () => {
  it('should refuse a name that another stage has', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockStageApi();
    renderApp(`${STAGES_PATH}/create`);

    // Act
    await user.type(await screen.findByRole('textbox', { name: 'Stage name' }), 'prod');
    await user.click(screen.getByRole('button', { name: 'Create stage' }));

    // Assert
    expect(await screen.findByText('A stage named prod already exists.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${API_PATH}/stages`)).toHaveLength(0);
  });

  it('should create a stage on the newest deployment', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockStageApi();
    renderApp(`${STAGES_PATH}/create`);

    // Act
    await user.type(await screen.findByRole('textbox', { name: 'Stage name' }), 'beta');
    await user.type(screen.getByRole('textbox', { name: /^Stage description/ }), 'Testers');
    await user.click(screen.getByRole('button', { name: 'Create stage' }));

    // Assert
    expect(await screen.findByText('Successfully created stage beta.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${API_PATH}/stages`)).toEqual([
      { stageName: 'beta', deploymentId: 'dep001', description: 'Testers', variables: {} },
    ]);
  });
});
