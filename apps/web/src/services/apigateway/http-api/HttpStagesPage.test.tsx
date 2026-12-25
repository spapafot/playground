import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createHttpApiDetail, createHttpStage } from '../apigateway-test-data';

const api = createHttpApiDetail();
const API_PATH = `/api/apigateway/http-apis/${api.id}`;
const STAGES_API_PATH = `${API_PATH}/stages`;
const STAGES_PATH = `/apigateway/apis/http/${api.id}/stages`;
const defaultStage = createHttpStage();
const devStage = createHttpStage({ name: 'dev', autoDeploy: false, deploymentId: null });

function mockStagesApi(stages = [defaultStage, devStage]) {
  return mockApi({
    [API_PATH]: { body: { api } },
    [STAGES_API_PATH]: { body: { stages } },
    [`POST ${STAGES_API_PATH}/dev/deployments`]: {
      status: 201,
      body: { deployment: { deploymentId: 'dep777' } },
    },
    [`PATCH ${STAGES_API_PATH}/dev`]: { status: 204 },
    [`DELETE ${STAGES_API_PATH}/dev`]: { status: 204 },
    [`POST ${STAGES_API_PATH}`]: { status: 201, body: { stage: devStage } },
  });
}

/** The side navigation's "Deploy" section header is a button too. */
function getHeaderDeployButton() {
  return within(screen.getByRole('main')).getByRole('button', { name: 'Deploy' });
}

describe('HttpStagesPage', () => {
  it('should list the stages and ask for one until a stage is chosen', async () => {
    // Arrange
    mockStagesApi();

    // Act
    renderApp(STAGES_PATH);

    // Assert
    const list = within(await screen.findByRole('radiogroup', { name: 'Stages for orders-api' }));
    expect(list.getByRole('radio', { name: '$default' })).not.toBeChecked();
    expect(list.getByRole('radio', { name: 'dev' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Stages' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Select a stage' })).toBeEnabled();
    expect(screen.getAllByText('Select a stage').length).toBeGreaterThan(1);
  });

  it('should show the chosen stage with the invoke URL the emulator serves it at', async () => {
    // Arrange
    const user = userEvent.setup();
    mockStagesApi();
    renderApp(STAGES_PATH);

    // Act
    await user.click(await screen.findByRole('radio', { name: 'dev' }));

    // Assert
    expect(await screen.findByRole('heading', { name: 'Stage details' })).toBeVisible();
    expect(screen.getByText(`${api.apiEndpoint}/dev`)).toBeInTheDocument();
    expect(screen.getByText('Disabled')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stage: dev' })).toBeInTheDocument();
  });

  it('should open a stage from the stage control in the header', async () => {
    // Arrange
    const user = userEvent.setup();
    mockStagesApi();
    renderApp(STAGES_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Select a stage' }));
    await user.click(await screen.findByRole('menuitem', { name: '$default' }));

    // Assert
    expect(await screen.findByRole('radio', { name: '$default' })).toBeChecked();
    expect(screen.getByText(api.apiEndpoint ?? '')).toBeInTheDocument();
  });

  it('should filter the stage list with Search', async () => {
    // Arrange
    const user = userEvent.setup();
    mockStagesApi();
    renderApp(STAGES_PATH);
    await screen.findByRole('radio', { name: 'dev' });

    // Act
    await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'dev');

    // Assert
    expect(screen.getByRole('radio', { name: 'dev' })).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: '$default' })).not.toBeInTheDocument();
  });

  it('should deploy the chosen stage from the header Deploy', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockStagesApi();
    renderApp(`${STAGES_PATH}?stage=dev`);
    await screen.findByRole('heading', { name: 'Stage details' });

    // Act
    await user.click(getHeaderDeployButton());
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: 'Deploy' }));

    // Assert
    expect(
      await screen.findByText('Successfully deployed to stage dev (deployment dep777).'),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', `${STAGES_API_PATH}/dev/deployments`)).toEqual([{}]);
  });

  it('should not deploy when every stage deploys automatically', async () => {
    // Arrange
    const user = userEvent.setup();
    mockStagesApi([defaultStage]);
    renderApp(STAGES_PATH);
    await screen.findByRole('radio', { name: '$default' });

    // Act
    await user.click(getHeaderDeployButton());

    // Assert
    const dialog = within(await screen.findByRole('dialog'));
    expect(
      await dialog.findByText(/Every stage of this API deploys changes automatically/),
    ).toBeVisible();
    expect(dialog.getByRole('button', { name: 'Deploy' })).toBeDisabled();
  });

  it('should turn on auto-deploy from the Edit dialog', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockStagesApi();
    renderApp(`${STAGES_PATH}?stage=dev`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('checkbox', { name: /Enable automatic deployment/ }));
    await user.click(dialog.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Successfully updated stage dev.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', `${STAGES_API_PATH}/dev`)).toEqual([
      { autoDeploy: true },
    ]);
  });

  it('should send nothing when auto-deploy did not change', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockStagesApi();
    renderApp(`${STAGES_PATH}?stage=dev`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: 'Save' }));

    // Assert
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', `${STAGES_API_PATH}/dev`)).toEqual([]);
  });

  it('should delete the chosen stage and ask for a stage again', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockStagesApi();
    renderApp(`${STAGES_PATH}?stage=dev`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Successfully deleted stage dev.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', `${STAGES_API_PATH}/dev`)).toHaveLength(1);
    expect(await screen.findByRole('button', { name: 'Select a stage' })).toBeInTheDocument();
  });

  it('should confirm the deletion after the refreshed list no longer has the stage', async () => {
    // Arrange
    const user = userEvent.setup();
    let stages = [defaultStage, devStage];
    mockApi({
      [API_PATH]: { body: { api } },
      [STAGES_API_PATH]: () => ({ body: { stages } }),
      [`DELETE ${STAGES_API_PATH}/dev`]: () => {
        stages = [defaultStage];
        return { status: 204 };
      },
    });
    renderApp(`${STAGES_PATH}?stage=dev`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Successfully deleted stage dev.')).toBeVisible();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('CreateStagePage', () => {
  it('should create a stage with its auto-deploy choice', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockStagesApi();
    renderApp(`${STAGES_PATH}/create`);

    // Act
    await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'dev');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findByText('Successfully created stage dev.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', STAGES_API_PATH)).toEqual([
      { name: 'dev', autoDeploy: false },
    ]);
  });

  it('should refuse a stage name with blanks', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockStagesApi();
    renderApp(`${STAGES_PATH}/create`);

    // Act
    await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'my stage');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findByText(/can contain only alphanumeric/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', STAGES_API_PATH)).toHaveLength(0);
  });
});
