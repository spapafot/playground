import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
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

  it('should refuse an unknown sink on Validate and on Create without saving', async () => {
    // Arrange: the emulator calls this configuration valid and would save it
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...baseRoutes(),
      [`POST ${telemetryApiUrls.pipelineValidations}`]: { body: { errors: [] } },
    });
    renderApp(CREATE_PATH);
    await user.type(await screen.findByRole('textbox', { name: 'Pipeline name' }), 'new-logs');
    fireEvent.change(screen.getByLabelText('Pipeline configuration'), {
      target: { value: 'pipeline:\n  source:\n    http: {}\n  sink:\n    - bogus: {}\n' },
    });
    const message =
      'sink[0]: bogus is not a pipeline sink. Logs pipelines send to cloudwatch_logs and metrics pipelines to cloudwatch_metrics.';

    // Act
    await user.click(screen.getByRole('button', { name: 'Validate' }));
    const validated = await screen.findByText(message);
    await user.click(screen.getByRole('button', { name: 'Create pipeline' }));

    // Assert
    expect(validated).toBeVisible();
    expect(screen.getByText('The configuration has 1 error')).toBeVisible();
    expect(screen.queryByText('The configuration is valid.')).not.toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', telemetryApiUrls.pipelines)).toEqual([]);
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

  it('should test sample records and show each processed record or error', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...baseRoutes(),
      [`POST ${telemetryApiUrls.pipelineTests}`]: {
        body: {
          results: [
            { record: { data: '{"a":1,"env":"test"}', format: 'JSON' }, error: null },
            { record: null, error: 'the parse_json processor cannot read the record' },
          ],
        },
      },
    });
    renderApp(CREATE_PATH);
    const records = await screen.findByRole('textbox', { name: /^Sample records/ });
    await user.click(screen.getByRole('button', { name: 'Test pipeline' }));
    expect(screen.getByText('Enter at least one sample record.')).toBeVisible();

    // Act
    fireEvent.change(records, { target: { value: '{"a":1}\nnot json\n' } });
    await user.click(screen.getByRole('button', { name: 'Test pipeline' }));

    // Assert
    expect(await screen.findByText('{"a":1,"env":"test"}')).toBeVisible();
    expect(screen.getByText('The parse_json processor cannot read the record')).toBeVisible();
    expect(screen.getByText('1 of 2 records could not be processed.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', telemetryApiUrls.pipelineTests)).toEqual([
      {
        configuration: DEFAULT_PIPELINE_CONFIGURATION,
        recordFormat: 'STRING',
        signalType: 'LOG',
        records: ['{"a":1}', 'not json'],
      },
    ]);
    expect(getRequestBodies(fetchMock, 'POST', telemetryApiUrls.pipelines)).toEqual([]);
  });

  it('should refuse JSON records that do not parse and show a refused configuration', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...baseRoutes(),
      [`POST ${telemetryApiUrls.pipelineTests}`]: {
        status: 400,
        body: errorBody('ValidationException', 'The pipeline configuration is not valid.'),
      },
    });
    renderApp(CREATE_PATH);
    const records = await screen.findByRole('textbox', { name: /^Sample records/ });
    await user.click(screen.getByRole('button', { name: /^Record format/ }));
    await user.click(await screen.findByRole('option', { name: 'JSON' }));
    fireEvent.change(records, { target: { value: '{"a":1}\nnope' } });
    await user.click(screen.getByRole('button', { name: 'Test pipeline' }));
    expect(screen.getByText('Record 2 is not valid JSON.')).toBeVisible();

    // Act
    fireEvent.change(records, { target: { value: '{"a":1}' } });
    await user.click(screen.getByRole('button', { name: 'Test pipeline' }));

    // Assert
    expect(await screen.findByText('The pipeline could not be tested')).toBeVisible();
    expect(screen.getByText('The pipeline configuration is not valid.')).toBeVisible();
  });

  it('should keep the typed configuration when it was changed elsewhere and save again', async () => {
    // Arrange
    const user = userEvent.setup();
    const url = telemetryApiUrls.pipeline('app-logs');
    const opened = createPipeline('app-logs');
    const elsewhere = `${opened.configuration}# elsewhere`;
    const typed = `${opened.configuration}# mine`;
    const fetchMock = mockApi({
      ...baseRoutes(),
      ...changedElsewhere({
        read: `GET ${url}`,
        save: `PUT ${url}`,
        before: { pipeline: opened },
        after: { pipeline: { ...opened, configuration: elsewhere } },
        saved: { status: 200, body: { pipeline: opened } },
      }),
    });
    renderApp('/cloudwatch/ingestion/pipelines/app-logs/edit');
    const editor = await screen.findByRole('textbox', { name: 'Pipeline configuration' });
    fireEvent.change(editor, { target: { value: typed } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(
      await screen.findByText('The pipeline changed since you opened this page'),
    ).toBeVisible();
    expect(editor).toHaveValue(typed);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Pipeline app-logs was updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', url)).toEqual([
      { configuration: typed, loaded: opened.configuration },
      { configuration: typed, loaded: elsewhere },
    ]);
  });

  it('should validate without saving the pipeline it edits', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...baseRoutes(),
      [telemetryApiUrls.pipeline('app-logs')]: {
        body: {
          pipeline: {
            ...createPipeline('app-logs'),
            lastRefreshed: '2026-12-20T09:00:00.000Z',
            sourceProgress: { active: 1, total: 1 },
          },
        },
      },
      [`POST ${telemetryApiUrls.pipelineValidations}`]: { body: { errors: [] } },
    });
    renderApp('/cloudwatch/ingestion/pipelines/app-logs/edit');
    expect(await screen.findByText(/1 of 1 sources active/)).toBeVisible();

    // Act
    await user.click(screen.getByRole('button', { name: 'Validate' }));

    // Assert
    expect(await screen.findByText('The configuration is valid.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', telemetryApiUrls.pipeline('app-logs'))).toEqual([]);
  });
});
