import { screen, within } from '@testing-library/react';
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

const restApi = createRestApiDetail();
const STAGES_PATH = `/apigateway/apis/rest/${restApi.id}/stages`;
const API_PATH = `/api/apigateway/rest-apis/${restApi.id}`;
const STAGES_API_PATH = `${API_PATH}/stages`;
const DEPLOYMENTS_API_PATH = `${API_PATH}/deployments`;
const prodStage = createRestStage({ name: 'prod' });
const devStage = createRestStage({ name: 'dev', deploymentId: 'dep002' });

type User = ReturnType<typeof userEvent.setup>;

/** The stage list answers with the stages before the first deployment and after it. */
function mockStagesApi(
  stagesBefore: RestStage[],
  stagesAfter: RestStage[] = stagesBefore,
  stagesResponse?: MockApiResponse,
) {
  let hasDeployed = false;
  return mockApi({
    [API_PATH]: { body: { restApi } },
    [STAGES_API_PATH]: () =>
      stagesResponse ?? { body: { stages: hasDeployed ? stagesAfter : stagesBefore } },
    [`POST ${DEPLOYMENTS_API_PATH}`]: () => {
      hasDeployed = true;
      return { status: 201, body: { deployment: { deploymentId: 'dep002' } } };
    },
    [`DELETE ${STAGES_API_PATH}/prod`]: { status: 204 },
  });
}

async function openDeployDialog(user: User) {
  await screen.findByRole('heading', { level: 1, name: 'pets-api' });
  await user.click(screen.getAllByRole('button', { name: 'Deploy API' })[0] as HTMLElement);
  return within(await screen.findByRole('dialog'));
}

describe('RestStagesPage', () => {
  it('should list the stages with their invoke URLs', async () => {
    // Arrange
    mockStagesApi([prodStage]);

    // Act
    renderApp(STAGES_PATH);

    // Assert
    const table = within(await screen.findByRole('table', { name: 'Stages' }));
    expect(await table.findByText('prod')).toBeInTheDocument();
    expect(table.getByText(prodStage.invokeUrl)).toBeInTheDocument();
    expect(table.getByText('dep001')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /^Stages/ })).toHaveTextContent('(1)');
    const sideNavigation = within(screen.getByRole('navigation', { name: 'Service navigation' }));
    expect(sideNavigation.getByRole('link', { name: 'Stages' })).toHaveAttribute(
      'aria-current',
      'page',
    );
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
    const fetchMock = mockStagesApi([prodStage], [prodStage, devStage]);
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

  it('should delete the selected stage after confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockStagesApi([prodStage]);
    renderApp(STAGES_PATH);
    await user.click(await screen.findByRole('radio', { name: 'Select prod' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Stage prod deleted successfully.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', `${STAGES_API_PATH}/prod`)).toHaveLength(1);
  });

  it('should show an error when the stages cannot be loaded', async () => {
    // Arrange
    mockStagesApi([], [], {
      status: 500,
      body: errorBody('InternalError', 'Stage listing failed.'),
    });

    // Act
    renderApp(STAGES_PATH);

    // Assert
    expect(await screen.findByText('Stage listing failed.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});
