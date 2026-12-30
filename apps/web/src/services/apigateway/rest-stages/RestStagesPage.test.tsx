import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  mockApi,
  renderApp,
  type MockApiResponse,
} from '../../../test/test-utils';
import { createRestApiDetail, createRestStage } from '../apigateway-test-data';
import type { RestStage } from '../apigateway-types';
import { createAccount, createDeployment, createRestStageDetail } from './rest-stages-test-data';
import type { RestDeployment, RestStageDetail } from './rest-stages-types';

const restApi = createRestApiDetail();
const STAGES_PATH = `/apigateway/apis/rest/${restApi.id}/stages`;
const API_PATH = `/api/apigateway/rest-apis/${restApi.id}`;
const STAGES_API_PATH = `${API_PATH}/stages`;
const DEPLOYMENTS_API_PATH = `${API_PATH}/deployments`;
const prodStage = createRestStage({ name: 'prod' });
const devStage = createRestStage({ name: 'dev', deploymentId: 'dep002' });
const prodDetail = createRestStageDetail({
  name: 'prod',
  variables: { color: 'blue' },
  throttling: { enabled: true, rateLimit: 100, burstLimit: 50 },
});
const activeDeployment = createDeployment({ id: 'dep001', stages: ['prod'] });
const olderDeployment = createDeployment({
  id: 'dep000',
  description: 'First version',
  createdDate: '2026-01-01T10:00:00.000Z',
});

type User = ReturnType<typeof userEvent.setup>;

interface StagesApiOptions {
  stagesAfter?: RestStage[];
  stagesResponse?: MockApiResponse;
  detail?: RestStageDetail;
  deployments?: RestDeployment[];
}

/** The stage list answers with the stages before the first change and after it. */
function mockStagesApi(stagesBefore: RestStage[], options: StagesApiOptions = {}) {
  const { stagesAfter = stagesBefore, stagesResponse, detail = prodDetail } = options;
  let hasChanged = false;
  return mockApi({
    [API_PATH]: { body: { restApi } },
    [STAGES_API_PATH]: () =>
      stagesResponse ?? { body: { stages: hasChanged ? stagesAfter : stagesBefore } },
    [`${STAGES_API_PATH}/prod`]: { body: { stage: detail } },
    '/api/apigateway/account': { body: { account: createAccount() } },
    [DEPLOYMENTS_API_PATH]: {
      body: { deployments: options.deployments ?? [activeDeployment, olderDeployment] },
    },
    [`POST ${DEPLOYMENTS_API_PATH}`]: () => {
      hasChanged = true;
      return { status: 201, body: { deployment: { deploymentId: 'dep002' } } };
    },
    [`DELETE ${STAGES_API_PATH}/prod`]: () => {
      hasChanged = true;
      return { status: 204 };
    },
    [`PUT ${STAGES_API_PATH}/prod/deployment`]: { body: { stage: detail } },
    [`DELETE ${DEPLOYMENTS_API_PATH}/dep000`]: { status: 204 },
    [`POST ${STAGES_API_PATH}/prod/canary/promote`]: { body: { stage: detail } },
  });
}

async function openDeployDialog(user: User) {
  await screen.findByRole('heading', { level: 1, name: 'pets-api' });
  await user.click(screen.getAllByRole('button', { name: 'Deploy API' })[0] as HTMLElement);
  return within(await screen.findByRole('dialog'));
}

describe('RestStagesPage', () => {
  it('should list the stages and show the chosen stage with its limits', async () => {
    // Arrange
    mockStagesApi([prodStage, devStage]);

    // Act
    renderApp(`${STAGES_PATH}?stage=prod`);

    // Assert
    expect(await screen.findByRole('heading', { name: 'Stage details' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'prod' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'dev' })).not.toBeChecked();
    expect(screen.getByText(prodDetail.invokeUrl)).toBeInTheDocument();
    expect(screen.getByText('100 requests per second')).toBeInTheDocument();
    expect(screen.getByText('50 requests')).toBeInTheDocument();
    const sideNavigation = within(screen.getByRole('navigation', { name: 'Service navigation' }));
    expect(sideNavigation.getByRole('link', { name: 'Stages' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('should link the web ACL of the stage', async () => {
    // Arrange
    const webAclArn = 'arn:aws:wafv2:us-east-1:000000000000:regional/webacl/shop-acl/1a';
    mockStagesApi([prodStage], { detail: { ...prodDetail, webAclArn } });

    // Act
    renderApp(`${STAGES_PATH}?stage=prod`);

    // Assert
    expect(await screen.findByRole('link', { name: 'shop-acl' })).toHaveAttribute(
      'href',
      '/waf/web-acls?webAcl=regional%2Fshop-acl%2F1a',
    );
  });

  it('should ask to choose a stage until one is chosen', async () => {
    // Arrange
    const user = userEvent.setup();
    mockStagesApi([prodStage]);
    renderApp(STAGES_PATH);
    expect(await screen.findByText('Select a stage')).toBeInTheDocument();

    // Act
    await user.click(await screen.findByRole('radio', { name: 'prod' }));

    // Assert
    expect(await screen.findByRole('heading', { name: 'Stage details' })).toBeInTheDocument();
  });

  it('should say so when the stage in the address does not exist', async () => {
    // Arrange
    mockStagesApi([prodStage]);

    // Act
    renderApp(`${STAGES_PATH}?stage=missing`);

    // Assert
    expect(await screen.findByText('Stage not found')).toBeInTheDocument();
  });

  it('should offer a deployment when there are no stages', async () => {
    // Arrange
    const user = userEvent.setup();
    mockStagesApi([]);
    renderApp(STAGES_PATH);
    expect(await screen.findByText('No stages')).toBeInTheDocument();
    expect(screen.getByText('Deploy the API to create a stage.')).toBeInTheDocument();

    // Act
    await user.click(screen.getAllByRole('button', { name: 'Deploy API' })[1] as HTMLElement);

    // Assert
    expect(await screen.findByRole('dialog')).toHaveTextContent('Deploy API');
  });

  it('should deploy to a new stage and show its invoke URL', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockStagesApi([prodStage], { stagesAfter: [prodStage, devStage] });
    renderApp(STAGES_PATH);
    const dialog = await openDeployDialog(user);
    expect(dialog.getByRole('button', { name: /^Stage/ })).toHaveTextContent('*New stage*');

    // Act
    await user.type(dialog.getByRole('textbox', { name: /^Stage name/ }), 'dev');
    await user.type(dialog.getByRole('textbox', { name: /^Deployment description/ }), 'first');
    await user.click(dialog.getByRole('button', { name: 'Deploy' }));

    // Assert
    expect(await screen.findByText('Successfully deployed to stage dev.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', DEPLOYMENTS_API_PATH)).toEqual([
      { stageName: 'dev', description: 'first' },
    ]);
    expect(await screen.findAllByText(devStage.invokeUrl)).not.toHaveLength(0);
  });

  it('should redeploy an existing stage without asking for a name', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockStagesApi([prodStage]);
    renderApp(STAGES_PATH);
    const dialog = await openDeployDialog(user);

    // Act
    await user.click(dialog.getByRole('button', { name: /^Stage/ }));
    await user.click(await dialog.findByRole('option', { name: 'prod' }));
    await user.click(dialog.getByRole('button', { name: 'Deploy' }));

    // Assert
    expect(await screen.findByText('Successfully deployed to stage prod.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', DEPLOYMENTS_API_PATH)).toEqual([
      { stageName: 'prod' },
    ]);
  });

  it('should refuse a new stage name with a space', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockStagesApi([]);
    renderApp(STAGES_PATH);
    const dialog = await openDeployDialog(user);

    // Act
    await user.type(dialog.getByRole('textbox', { name: /^Stage name/ }), 'my stage');
    await user.click(dialog.getByRole('button', { name: 'Deploy' }));

    // Assert
    expect(
      await dialog.findByText(
        'Stage names can contain only alphanumeric characters, hyphens and underscores.',
      ),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', DEPLOYMENTS_API_PATH)).toHaveLength(0);
  });

  it('should delete the chosen stage and keep the success message', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockStagesApi([prodStage, devStage], { stagesAfter: [devStage] });
    renderApp(`${STAGES_PATH}?stage=prod`);
    await screen.findByRole('heading', { name: 'Stage details' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete stage' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Successfully deleted stage prod.')).toBeInTheDocument();
    expect(await screen.findByText('Select a stage')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', `${STAGES_API_PATH}/prod`)).toHaveLength(1);
    expect(getRequestBodies(fetchMock, 'GET', `${STAGES_API_PATH}/prod`)).toHaveLength(1);
  });

  it('should show an error when the stages cannot be loaded', async () => {
    // Arrange
    mockStagesApi([], {
      stagesResponse: { status: 500, body: errorBody('InternalError', 'Stage listing failed.') },
    });

    // Act
    renderApp(STAGES_PATH);

    // Assert
    expect(await screen.findByText('Stage listing failed.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});

describe('RestStagesPage tabs', () => {
  it('should link to the execution log group once CloudWatch logs are on', async () => {
    // Arrange
    const logged = createRestStageDetail({
      name: 'prod',
      logging: { level: 'INFO', dataTrace: false, detailedMetrics: true },
    });
    mockStagesApi([prodStage], { detail: logged });

    // Act
    renderApp(`${STAGES_PATH}?stage=prod`);

    // Assert
    const logGroupName = `API-Gateway-Execution-Logs_${restApi.id}/prod`;
    expect(await screen.findByRole('link', { name: logGroupName })).toHaveAttribute(
      'href',
      `/cloudwatch/log-groups/${encodeURIComponent(logGroupName)}`,
    );
    expect(screen.getByText('Errors and info logs')).toBeInTheDocument();
  });

  it('should list the stage variables', async () => {
    // Arrange
    mockStagesApi([prodStage]);

    // Act
    renderApp(`${STAGES_PATH}?stage=prod&tab=variables`);

    // Assert
    const table = within(await screen.findByRole('table', { name: 'Stage variables' }));
    expect(table.getByText('color')).toBeInTheDocument();
    expect(table.getByText('blue')).toBeInTheDocument();
  });

  it('should roll the stage back to an earlier deployment', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockStagesApi([prodStage]);
    renderApp(`${STAGES_PATH}?stage=prod&tab=deployments`);
    const table = within(await screen.findByRole('table', { name: 'Deployment history' }));
    expect(await table.findByText('Active')).toBeInTheDocument();

    // Act
    await user.click(table.getByRole('radio', { name: 'Select dep000' }));
    await user.click(screen.getByRole('button', { name: 'Change active deployment' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: 'Change active deployment' }));

    // Assert
    expect(await screen.findByText('Stage prod now serves deployment dep000.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${STAGES_API_PATH}/prod/deployment`)).toEqual([
      { deploymentId: 'dep000' },
    ]);
  });

  it('should not delete a deployment that a stage serves', async () => {
    // Arrange
    const user = userEvent.setup();
    mockStagesApi([prodStage]);
    renderApp(`${STAGES_PATH}?stage=prod&tab=deployments`);
    const table = within(await screen.findByRole('table', { name: 'Deployment history' }));

    // Act
    await user.click(await table.findByRole('radio', { name: 'Select dep001' }));

    // Assert
    expect(screen.getByRole('button', { name: 'Delete deployment' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Change active deployment' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should delete an unused deployment', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockStagesApi([prodStage]);
    renderApp(`${STAGES_PATH}?stage=prod&tab=deployments`);
    const table = within(await screen.findByRole('table', { name: 'Deployment history' }));
    await user.click(await table.findByRole('radio', { name: 'Select dep000' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete deployment' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Successfully deleted deployment dep000.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', `${DEPLOYMENTS_API_PATH}/dep000`)).toHaveLength(1);
  });

  it('should offer a canary when the stage has none', async () => {
    // Arrange
    const user = userEvent.setup();
    mockStagesApi([prodStage]);
    renderApp(`${STAGES_PATH}?stage=prod&tab=canary`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create canary' }));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'Create canary' })).toBeVisible();
  });

  it('should promote the canary', async () => {
    // Arrange
    const user = userEvent.setup();
    const withCanary = createRestStageDetail({
      name: 'prod',
      canary: {
        percentTraffic: 20,
        deploymentId: 'dep002',
        stageVariableOverrides: { color: 'red' },
        useStageCache: false,
      },
    });
    const fetchMock = mockStagesApi([prodStage], { detail: withCanary });
    renderApp(`${STAGES_PATH}?stage=prod&tab=canary`);
    expect(await screen.findByText('20%')).toBeInTheDocument();
    expect(screen.getByText('80%')).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Promote canary' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: 'Promote canary' }));

    // Assert
    expect(
      await screen.findByText('Successfully promoted the canary of stage prod.'),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        getRequestBodies(fetchMock, 'POST', `${STAGES_API_PATH}/prod/canary/promote`),
      ).toHaveLength(1),
    );
  });
});
