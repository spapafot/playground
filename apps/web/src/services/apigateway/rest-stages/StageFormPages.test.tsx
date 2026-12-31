import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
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
const WEB_ACLS_PATH = '/api/waf/web-acls/options?scope=REGIONAL';
const WEB_ACL_ARN = 'arn:aws:wafv2:us-east-1:000000000000:regional/webacl/shop-acl/1a';

function mockStageApi(
  detail: RestStageDetail = prodDetail,
  cloudwatchRoleArn: string | null = null,
  overrides: Parameters<typeof mockApi>[0] = {},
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
    [`POST ${STAGE_API_PATH}/canary`]: { status: 201, body: { stage: detail } },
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
    [WEB_ACLS_PATH]: {
      body: { webAcls: [{ name: 'shop-acl', arn: WEB_ACL_ARN, description: null }] },
    },
    ...overrides,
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
    expect(body).toEqual({
      description: 'Live',
      tracingEnabled: true,
      accessLog: {
        destinationArn: 'arn:aws:logs:us-east-1:000000000000:log-group:access',
        format: expect.stringContaining('$context.requestId') as string,
      },
      loaded: { accessLog: false },
    });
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
    expect(body).toEqual({ clientCertificateId: 'cert01' });
  });

  it('should put a web ACL in front of the stage', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockStageApi();
    renderApp(`${STAGES_PATH}/prod/edit`);

    // Act
    await user.click(await screen.findByRole('button', { name: /^Web ACL/ }));
    await user.click(await screen.findByRole('option', { name: 'shop-acl' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated stage prod.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${STAGE_API_PATH}/settings`)).toEqual([
      { webAclArn: WEB_ACL_ARN },
    ]);
  });

  it('should take the web ACL off', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockStageApi({ ...prodDetail, webAclArn: WEB_ACL_ARN });
    renderApp(`${STAGES_PATH}/prod/edit`);

    // Act
    await user.click(await screen.findByRole('button', { name: /^Web ACL shop-acl/ }));
    await user.click(await screen.findByRole('option', { name: 'None' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated stage prod.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${STAGE_API_PATH}/settings`)).toEqual([
      { webAclArn: null },
    ]);
  });

  it('should keep the web ACL and save the rest when the list cannot be loaded', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockStageApi({ ...prodDetail, webAclArn: WEB_ACL_ARN }, null, {
      [WEB_ACLS_PATH]: { status: 503, body: errorBody('EMULATOR_UNREACHABLE', 'Gone.') },
    });
    renderApp(`${STAGES_PATH}/prod/edit`);
    expect(await screen.findByRole('button', { name: /^Web ACL shop-acl/ })).toBeVisible();

    // Act
    await user.type(screen.getByRole('textbox', { name: /^Stage description/ }), 'Live');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated stage prod.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${STAGE_API_PATH}/settings`)).toEqual([
      { description: 'Live' },
    ]);
  });

  it('should open with the stored settings and send only the limit that changed', async () => {
    // Arrange
    const user = userEvent.setup();
    let stored = prodDetail;
    const fetchMock = mockStageApi(prodDetail, null, {
      [STAGE_API_PATH]: () => ({ body: { stage: stored } }),
    });
    renderApp(`${STAGES_PATH}?stage=prod`);
    const [edit] = await screen.findAllByRole('button', { name: 'Edit' });
    stored = {
      ...prodDetail,
      description: 'Guarded',
      throttling: { enabled: true, rateLimit: 20, burstLimit: 10 },
      clientCertificateId: 'cert01',
    };

    // Act
    await user.click(edit!);
    expect(await screen.findByRole('spinbutton', { name: 'Rate' })).toHaveValue(20);
    expect(screen.getByRole('textbox', { name: /^Stage description/ })).toHaveValue('Guarded');
    await user.type(screen.getByRole('spinbutton', { name: 'Burst' }), '0');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated stage prod.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${STAGE_API_PATH}/settings`)).toEqual([
      { throttling: { burstLimit: 100 }, loaded: { throttling: true } },
    ]);
  });

  it('should say what was turned off elsewhere, then save the typed limit with the other one', async () => {
    // Arrange
    const user = userEvent.setup();
    const destinationArn = 'arn:aws:logs:us-east-1:000000000000:log-group:access';
    const format = '$context.requestId';
    const stored: RestStageDetail = {
      ...prodDetail,
      throttling: { enabled: true, rateLimit: 20, burstLimit: 10 },
      accessLog: { destinationArn, format },
    };
    const fetchMock = mockStageApi(prodDetail, null, {
      ...changedElsewhere({
        read: STAGE_API_PATH,
        save: `PUT ${STAGE_API_PATH}/settings`,
        before: { stage: stored },
        after: {
          stage: {
            ...prodDetail,
            throttling: { enabled: false, rateLimit: null, burstLimit: null },
          },
        },
        saved: { body: { stage: prodDetail } },
      }),
    });
    renderApp(`${STAGES_PATH}/prod/edit`);
    const burst = await screen.findByRole('spinbutton', { name: 'Burst' });

    // Act
    await user.type(burst, '0');
    await user.type(screen.getByRole('textbox', { name: 'Log format' }), ' $context.status');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(
      await screen.findByText(/Throttling is off now\. Custom access logging is off now\./),
    ).toBeInTheDocument();
    expect(burst).toHaveValue(100);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated stage prod.')).toBeInTheDocument();
    const newFormat = `${format} $context.status`;
    expect(getRequestBodies(fetchMock, 'PUT', `${STAGE_API_PATH}/settings`)).toEqual([
      {
        throttling: { burstLimit: 100 },
        accessLog: { format: newFormat },
        loaded: { throttling: true, accessLog: true },
      },
      {
        throttling: { rateLimit: 20, burstLimit: 100 },
        accessLog: { destinationArn, format: newFormat },
        loaded: { throttling: false, accessLog: false },
      },
    ]);
  });

  it('should name the log group and the format of access logs that were turned on elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const destinationArn = 'arn:aws:logs:us-east-1:000000000000:log-group:elsewhere';
    const withoutLogs: RestStageDetail = { ...prodDetail, accessLog: null };
    mockStageApi(prodDetail, null, {
      ...changedElsewhere({
        read: STAGE_API_PATH,
        save: `PUT ${STAGE_API_PATH}/settings`,
        before: { stage: withoutLogs },
        after: {
          stage: { ...prodDetail, accessLog: { destinationArn, format: '$context.status' } },
        },
      }),
    });
    renderApp(`${STAGES_PATH}/prod/edit`);
    await user.click(await screen.findByRole('checkbox', { name: /Custom access logging/ }));
    await user.type(
      screen.getByRole('textbox', { name: 'Access log destination ARN' }),
      'arn:aws:logs:us-east-1:000000000000:log-group:mine',
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    const text = `Access logs go to ${destinationArn} now, with the format $context.status.`;
    expect(await screen.findByText((content) => content.includes(text))).toBeInTheDocument();
  });

  it('should send nothing when nothing changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockStageApi();
    renderApp(`${STAGES_PATH}/prod/edit`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByRole('button', { name: 'Delete stage' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${STAGE_API_PATH}/settings`)).toEqual([]);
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
    expect(getRequestBodies(fetchMock, 'PUT', `${STAGE_API_PATH}/settings`)[0]).toEqual({
      logging: { level: 'ERROR', dataTrace: true },
      throttling: null,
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
      { variables: { size: 'large' } },
    ]);
    expect(await screen.findByRole('table', { name: 'Stage variables' })).toBeInTheDocument();
  });

  it('should name only the variables that the user removed or changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockStageApi({
      ...prodDetail,
      variables: { backend: 'a.example.com', color: 'blue', size: 'large' },
    });
    renderApp(`${STAGES_PATH}/prod/variables`);

    // Act
    await user.type(await screen.findByRole('textbox', { name: 'Value 3' }), 'r');
    await user.click(screen.getAllByRole('button', { name: 'Remove' })[1]!);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('Successfully updated the variables of stage prod.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${STAGE_API_PATH}/variables`)).toEqual([
      { variables: { color: null, size: 'larger' } },
    ]);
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
    expect(getRequestBodies(fetchMock, 'POST', `${STAGE_API_PATH}/canary`)).toEqual([
      { percentTraffic: 25, stageVariableOverrides: { color: 'red' }, useStageCache: false },
    ]);
  });

  const canary = {
    percentTraffic: 5,
    deploymentId: 'dep002',
    stageVariableOverrides: { color: 'red' },
    useStageCache: true,
  };

  it('should send only what changed in a canary, and create it again once it is gone', async () => {
    // Arrange
    const user = userEvent.setup();
    const stored: RestStageDetail = { ...prodDetail, canary };
    const fetchMock = mockStageApi(prodDetail, null, {
      ...changedElsewhere({
        read: STAGE_API_PATH,
        save: `PUT ${STAGE_API_PATH}/canary`,
        before: { stage: stored },
        after: { stage: prodDetail },
        saved: { body: { stage: prodDetail } },
      }),
    });
    renderApp(`${STAGES_PATH}/prod/canary`);
    const percent = await screen.findByRole('spinbutton', { name: 'Requests to the canary' });

    // Act
    await user.type(percent, '0');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText(/The stage has no canary now\./)).toBeInTheDocument();
    expect(percent).toHaveValue(50);
    await user.click(screen.getByRole('button', { name: 'Create canary' }));

    // Assert
    expect(
      await screen.findByText('Successfully created a canary for stage prod.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${STAGE_API_PATH}/canary`)).toEqual([
      { percentTraffic: 50 },
    ]);
    expect(getRequestBodies(fetchMock, 'POST', `${STAGE_API_PATH}/canary`)).toEqual([
      { percentTraffic: 50, stageVariableOverrides: { color: 'red' }, useStageCache: false },
    ]);
  });

  it('should change a canary that was created elsewhere the second time', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockStageApi(prodDetail, null, {
      ...changedElsewhere({
        read: STAGE_API_PATH,
        save: `POST ${STAGE_API_PATH}/canary`,
        before: { stage: prodDetail },
        after: { stage: { ...prodDetail, canary } },
        saved: { status: 201, body: { stage: prodDetail } },
      }),
    });
    renderApp(`${STAGES_PATH}/prod/canary`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create canary' }));
    expect(
      await screen.findByText(
        /now, with 5% of the requests and the stage variable overrides color = red\./,
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('Successfully updated the canary of stage prod.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${STAGE_API_PATH}/canary`)).toEqual([
      { percentTraffic: 10, stageVariableOverrides: { color: null } },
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
    expect(getRequestBodies(fetchMock, 'POST', `${STAGE_API_PATH}/canary`)).toHaveLength(0);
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
