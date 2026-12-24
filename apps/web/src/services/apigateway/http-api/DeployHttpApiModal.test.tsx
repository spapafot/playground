import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, expectErrorInDialog, mockApi, renderApp } from '../../../test/test-utils';
import { createHttpApiDetail, createHttpStage } from '../apigateway-test-data';

const api = createHttpApiDetail();
const API_PATH = `/api/apigateway/http-apis/${api.id}`;
// The CORS page loads no stages itself, so only the dialog asks for them
const CORS_PATH = `/apigateway/apis/http/${api.id}/cors`;
const HTTP_SERVER_ERROR = 500;
const devStage = createHttpStage({ name: 'dev', autoDeploy: false });

/** The side navigation's "Deploy" section header is a button too. */
function getHeaderDeployButton() {
  return within(screen.getByRole('main')).getByRole('button', { name: 'Deploy' });
}

describe('DeployHttpApiModal', () => {
  it('should show why the stages are missing and load them again on Retry', async () => {
    // Arrange
    const user = userEvent.setup();
    let stageRequests = 0;
    mockApi({
      [API_PATH]: { body: { api } },
      [`${API_PATH}/stages`]: () => {
        stageRequests += 1;
        return stageRequests === 1
          ? { status: HTTP_SERVER_ERROR, body: errorBody('InternalError', 'Stages are down') }
          : { body: { stages: [devStage] } };
      },
    });
    renderApp(CORS_PATH);
    await screen.findByText('No Origins are allowed');

    // Act
    await user.click(getHeaderDeployButton());
    const dialog = within(await screen.findByRole('dialog'));
    expect(await dialog.findByText('Failed to load stages')).toBeVisible();
    expect(dialog.getByText('Stages are down')).toBeVisible();
    expect(dialog.getByRole('button', { name: 'Deploy' })).toBeDisabled();
    await user.click(dialog.getByRole('button', { name: 'Retry' }));

    // Assert
    expect(await dialog.findByText('dev')).toBeVisible();
    expect(dialog.queryByText('Failed to load stages')).not.toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Deploy' })).toBeEnabled();
  });

  it('should show a refused deployment in the dialog', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [API_PATH]: { body: { api } },
      [`${API_PATH}/stages`]: { body: { stages: [devStage] } },
      [`POST ${API_PATH}/stages/dev/deployments`]: {
        status: 400,
        body: errorBody('BadRequestException', 'The API has no routes.'),
      },
    });
    renderApp(CORS_PATH);
    await screen.findByText('No Origins are allowed');
    await user.click(getHeaderDeployButton());
    const dialog = within(await screen.findByRole('dialog'));
    await dialog.findByText('dev');

    // Act
    await user.click(dialog.getByRole('button', { name: 'Deploy' }));

    // Assert
    await expectErrorInDialog('Deploy API', {
      header: 'Failed to deploy to stage dev',
      message: 'The API has no routes.',
    });
  });
});
