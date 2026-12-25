import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../../test/test-utils';
import {
  countNewRoles,
  nameNewRole,
  NEW_ROLE_KEPT_TEXT,
  NEW_ROLE_ROUTES,
} from '../../../components/bedrock-component-test-utils';
import {
  API,
  createEvaluationRoutes,
  NOVA_PRO_ID,
  PAGES,
  ROLE_ARN,
} from '../../build-assess-test-data';
import { fill, selectNovaPro } from '../form/evaluation-test-steps';
import { toDatasets } from './programmatic-form';

const CREATE_PATH = `${PAGES.evaluations}/create`;
const OUTPUT_FIELD = 'Specify the S3 location S3 URI';

describe('CreateProgrammaticEvaluationPage', () => {
  it('should create the role, then a summarization job without the removed metric', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(createEvaluationRoutes());
    renderApp(CREATE_PATH);
    await screen.findByRole('textbox', { name: 'Evaluation name' });

    // Act
    fill('Evaluation name', 'lc-eval');
    await selectNovaPro(user, 'Select model');
    await user.click(screen.getByRole('radio', { name: /Text summarization/ }));
    await user.click(screen.getByRole('button', { name: 'Remove Toxicity' }));
    fill(OUTPUT_FIELD, 's3://lc-bucket/results/');
    fill('Service role name', 'lc-eval-role');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findByText('Evaluation job lc-eval created.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', API.serviceRoles)).toEqual([
      { roleName: 'lc-eval-role' },
    ]);
    expect(getRequestBodies(fetchMock, 'POST', API.jobs)).toEqual([
      {
        jobName: 'lc-eval',
        source: { type: 'model', modelIdentifier: NOVA_PRO_ID },
        datasets: [
          {
            taskType: 'Summarization',
            name: 'Builtin.Gigaword',
            metricNames: ['Builtin.Accuracy', 'Builtin.Robustness'],
          },
        ],
        outputS3Uri: 's3://lc-bucket/results/',
        roleArn: ROLE_ARN,
      },
    ]);
  });

  it('should show what is missing and send nothing', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(createEvaluationRoutes());
    renderApp(CREATE_PATH);
    await user.click(await screen.findByRole('radio', { name: /Text classification/ }));
    const robustness = screen.getByRole('group', { name: 'Robustness metric' });

    // Act
    await user.click(within(robustness).getByRole('checkbox', { name: /Clothing Reviews/ }));
    const accuracy = screen.getByRole('group', { name: 'Accuracy metric' });
    await user.click(within(accuracy).getByRole('radio', { name: /Use your own prompt dataset/ }));
    fill('Prompt dataset of Accuracy S3 URI', 's3://lc-bucket/prompts/');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(screen.getByText('Select a model.')).toBeInTheDocument();
    expect(screen.getByText('Choose at least one dataset.')).toBeInTheDocument();
    expect(screen.getByText(/Enter the S3 URI of a .jsonl file/)).toBeInTheDocument();
    expect(screen.getByText('Enter the S3 URI for the evaluation results.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', API.serviceRoles)).toHaveLength(0);
    expect(getRequestBodies(fetchMock, 'POST', API.jobs)).toHaveLength(0);
  });

  it('should keep the new role of a job that was created but not read', async () => {
    // Arrange
    const user = userEvent.setup();
    const failure = 'The evaluation job was created, but it could not be read afterwards: No.';
    const fetchMock = mockApi({
      ...createEvaluationRoutes(),
      [`POST ${API.jobs}`]: { status: 500, body: errorBody('InternalError', failure) },
      ...NEW_ROLE_ROUTES,
    });
    renderApp(CREATE_PATH);
    await screen.findByRole('textbox', { name: 'Evaluation name' });
    await selectNovaPro(user, 'Select model');
    fill(OUTPUT_FIELD, 's3://lc-bucket/results/');
    await nameNewRole(user);

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findByText(`${failure} ${NEW_ROLE_KEPT_TEXT}`)).toBeInTheDocument();
    expect(countNewRoles(fetchMock)).toEqual({ made: 1, deleted: 0 });
  });

  it('should show why a create failed and delete the new role again', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'an evaluation job named lc-eval already exists';
    const fetchMock = mockApi({
      ...createEvaluationRoutes(),
      [`POST ${API.jobs}`]: { status: 409, body: errorBody('ConflictException', message) },
      ...NEW_ROLE_ROUTES,
    });
    renderApp(CREATE_PATH);
    await screen.findByRole('textbox', { name: 'Evaluation name' });
    await selectNovaPro(user, 'Select model');
    fill(OUTPUT_FIELD, 's3://lc-bucket/results/');
    await nameNewRole(user);

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));
    expect(await screen.findByText(message)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    await waitFor(() => expect(getRequestBodies(fetchMock, 'POST', API.jobs)).toHaveLength(2));
    await waitFor(() => expect(countNewRoles(fetchMock)).toEqual({ made: 2, deleted: 2 }));
  });
});

describe('toDatasets', () => {
  it('should turn the datasets of each metric into the metrics of each dataset', () => {
    // Arrange
    const row = { usesOwnDataset: false, ownDatasetS3Uri: '', builtInDatasets: [] };
    const ownRow = { ...row, usesOwnDataset: true };

    // Act
    const datasets = toDatasets({
      taskType: 'Generation',
      rows: [
        { ...row, metric: 'Toxicity', builtInDatasets: ['Bold', 'TREX'] },
        { ...row, metric: 'Robustness', builtInDatasets: ['TREX'] },
        { ...ownRow, metric: 'Accuracy', ownDatasetS3Uri: 's3://a-bucket/prompts.jsonl' },
        { ...ownRow, metric: 'Other', ownDatasetS3Uri: 's3://b-bucket/prompts.jsonl' },
      ],
    });

    // Assert
    const taskType = 'Generation';
    expect(datasets).toEqual([
      { taskType, name: 'Bold', metricNames: ['Toxicity'] },
      { taskType, name: 'TREX', metricNames: ['Toxicity', 'Robustness'] },
      {
        taskType,
        name: 'prompts',
        s3Uri: 's3://a-bucket/prompts.jsonl',
        metricNames: ['Accuracy'],
      },
      {
        taskType,
        name: 'prompts-2',
        s3Uri: 's3://b-bucket/prompts.jsonl',
        metricNames: ['Other'],
      },
    ]);
  });
});
