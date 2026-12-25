import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  API,
  createJob,
  createJobSummary,
  JOB_ARN,
  MODEL_OPTIONS,
  NOVA_PRO_ID,
  PAGES,
  ROLE_ARN,
} from '../build-assess-test-data';

const RUNNING_ARN = 'arn:aws:bedrock:us-east-1:000000000000:evaluation-job/00000running';
const RUNNING = createJobSummary({ arn: RUNNING_ARN, name: 'lc-running', status: 'InProgress' });

describe('EvaluationsPage', () => {
  it('should show the console empty state without Compare, Human or the RAG tab', async () => {
    // Arrange
    mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.jobs]: { body: { evaluationJobs: [] } },
    });

    // Act
    renderApp(PAGES.evaluations);

    // Assert
    expect(await screen.findByText('No model evaluations to display')).toBeVisible();
    expect(screen.getByRole('heading', { level: 2, name: /^Model evaluation\b/ })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Compare' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'RAG' })).toBeNull();
    expect(screen.queryByText('Human')).toBeNull();
    expect(screen.getByRole('button', { name: 'Stop' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
    expect(document.title).toBe('Evaluation Jobs List | Amazon Bedrock | us-east-1');
  });

  it('should list each job with its GMT time, status, model and evaluation type', async () => {
    // Arrange
    mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.jobs]: { body: { evaluationJobs: [createJobSummary()] } },
    });

    // Act
    renderApp(PAGES.evaluations);

    // Assert
    const link = await screen.findByRole('link', { name: 'lc-eval' });
    expect(link).toHaveAttribute('href', PAGES.evaluation(JOB_ARN));
    const row = within(screen.getByRole('row', { name: /lc-eval/ }));
    expect(row.getByText('November 20, 2026, 19:50:47 (GMT)')).toBeInTheDocument();
    expect(row.getByText('Completed')).toBeInTheDocument();
    expect(await row.findByText('Nova Pro')).toBeInTheDocument();
    expect(row.getByText('Automatic: Programmatic')).toBeInTheDocument();
  });

  it('should not offer Stop for a selected job that a refresh shows as completed', async () => {
    // Arrange
    const user = userEvent.setup();
    let job = RUNNING;
    mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.jobs]: () => ({ body: { evaluationJobs: [job] } }),
    });
    renderApp(PAGES.evaluations);
    await user.click(await screen.findByRole('checkbox', { name: 'Select lc-running' }));
    expect(screen.getByRole('button', { name: 'Stop' })).toBeEnabled();

    // Act
    job = { ...RUNNING, status: 'Completed' };
    await user.click(screen.getByRole('button', { name: 'Refresh model evaluations' }));

    // Assert
    await waitFor(() => expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled());
    expect(screen.getByRole('button', { name: 'Stop' })).toBeDisabled();
  });

  it('should stop only running jobs and delete only finished ones', async () => {
    // Arrange
    const user = userEvent.setup();
    let runningStatus = RUNNING.status;
    let isDeleted = false;
    const stopPath = `${API.job(RUNNING_ARN)}/stop`;
    const deletePath = `${API.jobs}/batch-delete`;
    const fetchMock = mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.jobs]: () => ({
        body: {
          evaluationJobs: [
            { ...RUNNING, status: runningStatus },
            ...(isDeleted ? [] : [createJobSummary()]),
          ],
        },
      }),
      [`POST ${stopPath}`]: () => {
        runningStatus = 'Stopping';
        return { status: 204 };
      },
      [`POST ${deletePath}`]: () => {
        isDeleted = true;
        return { body: { deleted: [{ arn: JOB_ARN, status: 'Deleting' }], errors: [] } };
      },
    });
    renderApp(PAGES.evaluations);
    await user.click(await screen.findByRole('checkbox', { name: 'Select lc-running' }));
    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();

    // Act
    await user.click(screen.getByRole('button', { name: 'Stop' }));
    const stopDialog = await screen.findByRole('dialog', {
      name: 'Stop evaluation job lc-running?',
    });
    await user.click(within(stopDialog).getByRole('button', { name: 'Stop' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Select lc-eval' }));
    expect(screen.getByRole('button', { name: 'Stop' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const deleteDialog = await screen.findByRole('dialog', {
      name: 'Delete evaluation job lc-eval?',
    });
    await user.type(within(deleteDialog).getByRole('textbox'), 'delete');
    await user.click(within(deleteDialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Stopping evaluation job lc-running.')).toBeVisible();
    expect(await screen.findByText('Evaluation job lc-eval deleted.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', stopPath)).toHaveLength(1);
    expect(getRequestBodies(fetchMock, 'POST', deletePath)).toEqual([{ jobArns: [JOB_ARN] }]);
  });
});

describe('CreateEvaluationPage', () => {
  function mockCreateApi() {
    return mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.buckets]: { body: { buckets: [{ name: 'lc-bucket', createdAt: null }] } },
      [`POST ${API.serviceRoles}`]: {
        status: 201,
        body: {
          role: {
            name: 'lc-eval-role',
            arn: ROLE_ARN,
            servicePrincipals: ['bedrock.amazonaws.com'],
            createdAt: null,
          },
        },
      },
      [`POST ${API.jobs}`]: {
        status: 201,
        body: { evaluationJob: createJob({ status: 'InProgress' }) },
      },
      [API.job(JOB_ARN)]: { body: { evaluationJob: createJob() } },
    });
  }

  it('should refuse an uppercase name, a missing model and a dataset that is not .jsonl', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi();
    renderApp(`${PAGES.evaluations}/create`);
    await user.type(await screen.findByPlaceholderText('Enter an evaluation name'), 'LC_Eval');
    await user.click(screen.getByRole('radio', { name: 'Use your own prompt dataset' }));
    await user.type(screen.getByPlaceholderText('Enter a dataset name'), 'my-prompts');
    await user.type(
      screen.getByRole('textbox', { name: 'S3 URI for your prompt dataset' }),
      's3://lc-bucket/prompts/',
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(
      screen.getAllByText(
        'Up to 63 lowercase letters, numbers and hyphens. Start and end with a letter or number.',
      ).length,
    ).toBeGreaterThan(1);
    expect(screen.getByText('Select a model.')).toBeInTheDocument();
    expect(
      screen.getByText('Enter the S3 URI of a .jsonl file, such as s3://bucket/prompts.jsonl.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Enter the S3 URI for the evaluation results.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', API.jobs)).toHaveLength(0);
  });

  it('should create the role, then a summarization job on a built-in dataset', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi();
    renderApp(`${PAGES.evaluations}/create`);
    await user.type(await screen.findByPlaceholderText('Enter an evaluation name'), 'lc-eval');
    await user.click(screen.getByRole('button', { name: 'Select model' }));
    const modal = await screen.findByRole('dialog', { name: 'Select model' });
    await user.click(await within(modal).findByRole('option', { name: 'Amazon' }));
    expect(within(modal).queryByRole('option', { name: /Titan Image Generator/ })).toBeNull();
    await user.click(within(modal).getByRole('option', { name: /Nova Pro/ }));
    await user.click(within(modal).getByRole('button', { name: 'Apply' }));
    await user.click(screen.getByRole('button', { name: /Task type/ }));
    await user.click(await screen.findByRole('option', { name: 'Text summarization' }));
    await user.click(screen.getByRole('checkbox', { name: /^Toxicity/ }));
    await user.type(
      screen.getByRole('textbox', { name: 'S3 URI for evaluation results' }),
      's3://lc-bucket/results/',
    );
    const roleName = screen.getByRole('textbox', { name: 'Service role name' });
    await user.clear(roleName);
    await user.type(roleName, 'lc-eval-role');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findByText('Evaluation job lc-eval created.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', API.serviceRoles)).toEqual([
      { roleName: 'lc-eval-role' },
    ]);
    expect(getRequestBodies(fetchMock, 'POST', API.jobs)).toEqual([
      {
        jobName: 'lc-eval',
        modelIdentifier: NOVA_PRO_ID,
        taskType: 'Summarization',
        datasetName: 'Builtin.Gigaword',
        metricNames: ['Builtin.Accuracy', 'Builtin.Robustness'],
        outputS3Uri: 's3://lc-bucket/results/',
        roleArn: ROLE_ARN,
      },
    ]);
    expect(await screen.findByRole('heading', { level: 1, name: 'lc-eval' })).toBeVisible();
  });
});

describe('EvaluationJobDetailsPage', () => {
  it('should show the configuration, the dataset and the results location', async () => {
    // Arrange
    mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.job(JOB_ARN)]: { body: { evaluationJob: createJob() } },
    });

    // Act
    renderApp(PAGES.evaluation(JOB_ARN));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'lc-eval' })).toBeVisible();
    expect(screen.getByText('Question and answer')).toBeInTheDocument();
    expect(screen.getByText('BoolQ')).toBeInTheDocument();
    expect(screen.getByText('Accuracy, Robustness')).toBeInTheDocument();
    expect(screen.getByText('s3://lc-bucket/results/')).toBeInTheDocument();
    expect(await screen.findByText(`Nova Pro (${NOVA_PRO_ID})`)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull();
  });

  it('should show why a job failed and offer Stop only while it runs', async () => {
    // Arrange
    mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.job(JOB_ARN)]: {
        body: {
          evaluationJob: createJob({
            status: 'Failed',
            failureMessages: ['The provided model identifier is invalid.'],
          }),
        },
      },
    });

    // Act
    renderApp(PAGES.evaluation(JOB_ARN));

    // Assert
    expect(await screen.findByText('The provided model identifier is invalid.')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull();
  });
});
