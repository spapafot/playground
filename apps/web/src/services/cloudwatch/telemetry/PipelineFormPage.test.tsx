import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { cloudwatchApiUrls } from '../cloudwatch-test-data';
import { DEFAULT_PIPELINE_CONFIGURATION } from './PipelineFormPage';
import { createPipeline, telemetryApiUrls } from './telemetry-test-data';

const CREATE_PATH = '/cloudwatch/ingestion/pipelines/create';

function baseRoutes() {
  return {
    [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
    [telemetryApiUrls.pipelines]: { body: { pipelines: [createPipeline('app-logs')] } },
  };
}

describe('PipelineFormPage', () => {
  it('should refuse a bad or taken name before sending anything', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(baseRoutes());
    renderApp(CREATE_PATH);
    const nameInput = await screen.findByRole('textbox', { name: 'Pipeline name' });

    // Act
    await user.type(nameInput, 'Logs');
    await user.click(screen.getByRole('button', { name: 'Create pipeline' }));

    // Assert
    expect(await screen.findByText(/start with a lowercase letter/)).toBeVisible();
    await user.clear(nameInput);
    await user.type(nameInput, 'app-logs');
    expect(await screen.findByText('A pipeline with this name already exists.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', telemetryApiUrls.pipelines)).toEqual([]);
  });

  it('should list the errors of a configuration when it is validated', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...baseRoutes(),
      [`POST ${telemetryApiUrls.pipelineValidations}`]: {
        body: {
          errors: [{ message: "required property 'pipeline' not found", field: 'pipeline' }],
        },
      },
    });
    renderApp(CREATE_PATH);
    const editor = await screen.findByLabelText('Pipeline configuration');
    fireEvent.change(editor, { target: { value: 'a: 1' } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Validate' }));

    // Assert
    expect(await screen.findByText('The configuration has 1 error')).toBeVisible();
    expect(screen.getByText("pipeline: required property 'pipeline' not found")).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', telemetryApiUrls.pipelineValidations)).toEqual([
      { configuration: 'a: 1' },
    ]);
  });

  it('should create a pipeline from the starting configuration', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...baseRoutes(),
      [`POST ${telemetryApiUrls.pipelines}`]: {
        status: 201,
        body: { pipeline: createPipeline('new-logs') },
      },
    });
    renderApp(CREATE_PATH);
    await user.type(await screen.findByRole('textbox', { name: 'Pipeline name' }), 'new-logs');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create pipeline' }));

    // Assert
    expect(await screen.findByText('Pipeline new-logs was created.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', telemetryApiUrls.pipelines)).toEqual([
      { name: 'new-logs', configuration: DEFAULT_PIPELINE_CONFIGURATION },
    ]);
  });

  it('should show a refused configuration under the editor when saving', async () => {
    // Arrange
    const user = userEvent.setup();
    const message =
      "The pipeline configuration is not valid. required property 'pipeline' not found";
    mockApi({
      ...baseRoutes(),
      [telemetryApiUrls.pipeline('app-logs')]: { body: { pipeline: createPipeline('app-logs') } },
      [`PUT ${telemetryApiUrls.pipeline('app-logs')}`]: {
        status: 400,
        body: errorBody('ValidationException', message),
      },
    });
    renderApp('/cloudwatch/ingestion/pipelines/app-logs/edit');
    expect(await screen.findByRole('heading', { level: 1, name: 'Edit app-logs' })).toBeVisible();
    expect(screen.getByText('Active')).toBeVisible();
    fireEvent.change(screen.getByLabelText('Pipeline configuration'), {
      target: { value: 'a: 1' },
    });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText(message)).toBeVisible();
  });
});
