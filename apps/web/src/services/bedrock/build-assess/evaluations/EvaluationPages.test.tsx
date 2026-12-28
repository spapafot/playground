import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  API,
  createJob,
  createJobSummary,
  JOB_ARN,
  JOB_ID,
  KNOWLEDGE_BASE_ID,
  KNOWLEDGE_BASES_BODY,
  MODEL_OPTIONS,
  NOVA_PRO_ID,
  PAGES,
} from '../build-assess-test-data';

const RUNNING_ARN = 'arn:aws:bedrock:us-east-1:000000000000:evaluation-job/00000running';
const RUNNING = createJobSummary({ arn: RUNNING_ARN, name: 'lc-running', status: 'InProgress' });

describe('EvaluationsPage', () => {
  it('should show the console empty state without Human', async () => {
    // Arrange
    mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.modelJobs]: { body: { evaluationJobs: [] } },
    });

    // Act
    renderApp(PAGES.evaluations);

    // Assert
    expect(await screen.findByText('No model evaluations to display')).toBeVisible();
    expect(screen.getByRole('heading', { level: 2, name: /^Model evaluation\b/ })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Compare' })).toBeDisabled();
    expect(screen.queryByText('Human')).toBeNull();
    expect(screen.getByRole('button', { name: 'Stop' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
    expect(document.title).toBe('Evaluation Jobs List | Amazon Bedrock | us-east-1');
  });

  it('should list each job with its GMT time, status, model and evaluation type', async () => {
    // Arrange
    mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.modelJobs]: { body: { evaluationJobs: [createJobSummary()] } },
    });

    // Act
    renderApp(PAGES.evaluations);

    // Assert
    const link = await screen.findByRole('link', { name: 'lc-eval' });
    expect(link).toHaveAttribute('href', PAGES.evaluation(JOB_ARN));
    const row = within(screen.getByRole('row', { name: /lc-eval/ }));
    expect(row.getByText('Fri, 20 Nov 2026 19:50:47')).toBeInTheDocument();
    expect(row.getByText('Completed')).toBeInTheDocument();
    expect(await row.findByRole('link', { name: NOVA_PRO_ID })).toHaveAttribute(
      'href',
      `/bedrock/model-catalog/${encodeURIComponent(NOVA_PRO_ID)}`,
    );
    expect(row.getByText('Automatic: Programmatic')).toBeInTheDocument();
  });

  it.each([
    ['Inference source', 'Models', { modelIdentifiers: ['a.model-v1:0'] }],
    ['Evaluation type', 'Models', { jobType: 'Automated', evaluatorModelIdentifiers: ['judge'] }],
    ['Inference source', 'RAG', { modelIdentifiers: [], knowledgeBaseIds: ['A-KB'] }],
  ])('should sort by "%s" in both directions in the %s tab', async (column, tab, changes) => {
    // Arrange
    const user = userEvent.setup();
    const last = createJobSummary({
      name: 'lc-last',
      ...(tab === 'RAG' && { modelIdentifiers: [], knowledgeBaseIds: [KNOWLEDGE_BASE_ID] }),
    });
    const first = createJobSummary({ arn: RUNNING_ARN, name: 'lc-first', ...changes });
    const body = { evaluationJobs: [last, first] };
    mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.modelJobs]: { body },
      [API.ragJobs]: { body },
      [API.knowledgeBases]: { body: KNOWLEDGE_BASES_BODY },
    });
    renderApp(PAGES.evaluations);
    await user.click(await screen.findByRole('tab', { name: tab }));
    await screen.findByRole('rowheader', { name: 'lc-last' });
    const namesInOrder = () =>
      screen.getAllByRole('rowheader').map(({ textContent }) => textContent);
    const header = () => screen.getByRole('columnheader', { name: new RegExp(column) });
    // The first button of a header sorts, the second one resizes the column
    const sort = () => user.click(within(header()).getAllByRole('button')[0] as HTMLElement);

    // Act
    await sort();
    const ascending = { sort: header().getAttribute('aria-sort'), names: namesInOrder() };
    await sort();

    // Assert
    expect(ascending).toEqual({ sort: 'ascending', names: ['lc-first', 'lc-last'] });
    expect(header()).toHaveAttribute('aria-sort', 'descending');
    expect(namesInOrder()).toEqual(['lc-last', 'lc-first']);
  });

  it('should list the RAG jobs with the name of their knowledge base in the RAG tab', async () => {
    // Arrange
    const user = userEvent.setup();
    const ragJob = createJobSummary({
      name: 'lc-rag',
      applicationType: 'RagEvaluation',
      modelIdentifiers: [],
      knowledgeBaseIds: [KNOWLEDGE_BASE_ID],
      evaluatorModelIdentifiers: [NOVA_PRO_ID],
    });
    mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.modelJobs]: { body: { evaluationJobs: [] } },
      [API.ragJobs]: { body: { evaluationJobs: [ragJob] } },
      [API.knowledgeBases]: { body: KNOWLEDGE_BASES_BODY },
    });
    renderApp(PAGES.evaluations);

    // Act
    await user.click(await screen.findByRole('tab', { name: 'RAG' }));

    // Assert
    const row = within(await screen.findByRole('row', { name: /lc-rag/ }));
    expect(await row.findByText('lc-docs')).toBeInTheDocument();
    expect(row.getByText('Automatic: LLM as a judge')).toBeInTheDocument();
    // The emulator writes no results for these jobs
    expect(screen.queryByRole('button', { name: 'Compare' })).toBeNull();
  });

  it('should not offer Stop for a selected job that a refresh shows as completed', async () => {
    // Arrange
    const user = userEvent.setup();
    let job = RUNNING;
    mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.modelJobs]: () => ({ body: { evaluationJobs: [job] } }),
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
      [API.modelJobs]: () => ({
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
    const deleteDialog = await screen.findByRole('dialog', { name: 'Delete evaluations' });
    const jobsToDelete = within(deleteDialog).getByRole('table', {
      name: 'Evaluation jobs to delete',
    });
    expect(within(jobsToDelete).getAllByRole('row')).toHaveLength(2);
    expect(within(jobsToDelete).getByRole('link', { name: 'lc-eval' })).toBeInTheDocument();
    await user.click(within(deleteDialog).getByRole('button', { name: 'Delete evaluations' }));

    // Assert
    expect(await screen.findByText('Stopping evaluation job lc-running.')).toBeVisible();
    expect(await screen.findByText('Evaluation job lc-eval deleted.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', stopPath)).toHaveLength(1);
    expect(getRequestBodies(fetchMock, 'POST', deletePath)).toEqual([{ jobArns: [JOB_ARN] }]);
  });
});

describe('EvaluationJobDetailsPage', () => {
  it('should show the summary, the metrics and the configuration of the job', async () => {
    // Arrange
    mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.job(JOB_ARN)]: { body: { evaluationJob: createJob() } },
    });

    // Act
    renderApp(PAGES.evaluation(JOB_ARN));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'lc-eval' })).toBeVisible();
    expect(
      screen.getByText('View information and results about your model evaluation job.'),
    ).toBeVisible();
    expect(screen.getByText('Inference task metrics (2)')).toBeInTheDocument();
    expect(screen.getByText('Builtin.Accuracy, Builtin.Robustness')).toBeInTheDocument();
    expect(screen.getAllByText('QuestionAndAnswer')).toHaveLength(2);
    expect(await screen.findByText('Nova Pro')).toBeInTheDocument();
    expect(screen.getByText('Default')).toBeInTheDocument();
    const folder = `results/lc-eval/${JOB_ID}/models/${NOVA_PRO_ID}/taskTypes/QuestionAndAnswer/datasets/`;
    expect(screen.getByRole('link', { name: `s3://lc-bucket/${folder}` })).toHaveAttribute(
      'href',
      `/s3/buckets/lc-bucket?prefix=${encodeURIComponent(folder)}`,
    );
    expect(screen.getByRole('button', { name: 'Delete' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull();
  });

  it('should show the inference parameters the job was created with', async () => {
    // Arrange
    const user = userEvent.setup();
    const inferenceParams = '{"inferenceConfig":{"maxTokens":512,"temperature":0}}';
    mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.job(JOB_ARN)]: {
        body: {
          evaluationJob: createJob({
            models: [{ modelIdentifier: NOVA_PRO_ID, inferenceParams }],
          }),
        },
      },
    });
    renderApp(PAGES.evaluation(JOB_ARN));

    // Act
    await user.click(await screen.findByRole('button', { name: 'See inference configuration' }));

    // Assert
    const dialog = await screen.findByRole('dialog', { name: 'Inference configuration' });
    expect(dialog).toHaveTextContent(/Maximum output tokens\s*512/);
    expect(dialog).toHaveTextContent(/Stop sequences\s*-/);
    expect(dialog).toHaveTextContent(/Temperature\s*0/);
    expect(dialog).toHaveTextContent(/Top P\s*-/);
  });

  it.each([
    '{"inferenceConfig":{"maxTokens":64},"additionalModelRequestFields":{"top_k":5}}',
    '{"inferenceConfig":{"stopSequences":"END"}}',
  ])('should show %s as JSON, because the rows would leave a part out', async (inferenceParams) => {
    // Arrange
    const user = userEvent.setup();
    const models = [{ modelIdentifier: NOVA_PRO_ID, inferenceParams }];
    mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.job(JOB_ARN)]: { body: { evaluationJob: createJob({ models }) } },
    });
    renderApp(PAGES.evaluation(JOB_ARN));

    // Act
    await user.click(await screen.findByRole('button', { name: 'See inference configuration' }));

    // Assert
    const dialog = within(await screen.findByRole('dialog', { name: 'Inference configuration' }));
    const json = dialog.getByLabelText('Inference configuration', { selector: 'pre' });
    expect(JSON.parse(json.textContent)).toEqual(JSON.parse(inferenceParams));
    expect(dialog.queryByText('Maximum output tokens')).toBeNull();
  });

  it('should show the knowledge base, the judge, the custom metrics, the key and the tags', async () => {
    // Arrange
    const keyArn = `arn:aws:kms:us-east-1:000000000000:key/11111111-2222-3333-4444-555555555555`;
    mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.jobTags(JOB_ARN)]: { body: { tags: { team: 'lc-search' } } },
      [API.job(JOB_ARN)]: {
        body: {
          evaluationJob: createJob({
            models: [],
            knowledgeBase: {
              knowledgeBaseId: 'LCKB123456',
              responseModelIdentifier: null,
              numberOfResults: 7,
              searchType: 'HYBRID',
              filter: { equals: { key: 'year', value: 2026 } },
            },
            evaluatorModelIdentifiers: [NOVA_PRO_ID],
            customMetrics: [
              {
                name: 'Politeness',
                instructions: 'Rate how polite {{prediction}} is.',
                ratingScale: [{ definition: 'Rude', value: 0 }],
              },
            ],
            kmsKeyArn: keyArn,
          }),
        },
      },
    });

    // Act
    renderApp(PAGES.evaluation(JOB_ARN));

    // Assert
    expect(await screen.findByRole('link', { name: 'LCKB123456' })).toHaveAttribute(
      'href',
      '/bedrock/knowledge-bases/LCKB123456',
    );
    expect(screen.getByText('None: retrieval only')).toBeInTheDocument();
    expect(screen.getByText('Hybrid search (semantic & text)')).toBeInTheDocument();
    expect(screen.getByText('Automatic: LLM as a judge')).toBeInTheDocument();
    expect(screen.getByText(/"year"/)).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Custom metrics' })).toHaveTextContent('0: Rude');
    expect(screen.getByText(keyArn)).toBeInTheDocument();
    expect(await screen.findByText('lc-search')).toBeInTheDocument();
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
