import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../../../test/test-utils';
import {
  API,
  createJob,
  createResult,
  JOB_ARN,
  MODEL_OPTIONS,
  PAGES,
} from '../../build-assess-test-data';
import type { EvaluationJob, EvaluationResult } from '../../build-assess-types';
import { formatScore } from './format-score';

function renderJob(results: EvaluationResult[], job: Partial<EvaluationJob> = {}) {
  const fetchMock = mockApi({
    [API.modelOptions]: { body: MODEL_OPTIONS },
    [API.jobReport(JOB_ARN)]: { body: { report: { results } } },
    [API.job(JOB_ARN)]: { body: { evaluationJob: createJob(job) } },
  });
  renderApp(PAGES.evaluation(JOB_ARN));
  return fetchMock;
}

describe('EvaluationReport', () => {
  it('should show the average of each metric and why another one has no score', async () => {
    renderJob([createResult()]);

    const metrics = await screen.findByRole('table', { name: 'Metrics of Builtin.BoolQ' });
    const [, accuracy, robustness] = within(metrics).getAllByRole('row');
    expect(accuracy).toHaveTextContent(/Accuracy.*0\.25.*1 of 1/);
    expect(robustness).toHaveTextContent(/Robustness.*Not scored.*0 of 1.*No robustness/);
  });

  it('should show the prompts with their response, ground truth and scores', async () => {
    renderJob([createResult()]);

    const prompts = await screen.findByRole('table', { name: 'Prompts of Builtin.BoolQ' });
    expect(within(prompts).getAllByRole('row')[1]).toHaveTextContent(
      /Is the sky blue\?.*It is\..*yes.*nature.*Accuracy: 0\.25/,
    );
  });

  it('should show the error of a prompt without a response and name the lines it left out', async () => {
    const record = {
      prompt: 'Hello',
      referenceResponse: null,
      category: null,
      response: null,
      scores: [],
      error: 'The model does not run.',
    };
    renderJob([createResult({ responseCount: 0, unreadableCount: 2, records: [record] })]);

    expect(await screen.findByText('The model does not run.')).toBeInTheDocument();
    expect(screen.getByText(/2 lines of the result file are not results/)).toBeInTheDocument();
  });

  it('should say that only the first prompts are listed when the dataset is longer', async () => {
    renderJob([createResult({ recordCount: 300 })]);

    expect(await screen.findByText(/The first 1 prompts\. The scores above/)).toBeInTheDocument();
  });

  it('should show one summary for each dataset', async () => {
    renderJob([createResult(), createResult({ datasetName: 'prompts' })]);

    expect(await screen.findByRole('table', { name: 'Metrics of prompts' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { name: 'Metrics summary' })).toHaveLength(2);
  });

  it.each<[string, Partial<EvaluationJob>, string]>([
    ['nothing else is known', {}, 'The job wrote no results to its S3 location.'],
    [
      'the job failed',
      { status: 'Failed', applicationType: 'RagEvaluation' },
      'The job failed and wrote no results to its S3 location.',
    ],
    [
      'the job was stopped',
      { status: 'Stopped' },
      'The job wrote no results to its S3 location. It was stopped.',
    ],
    [
      'the job evaluates a RAG system',
      { applicationType: 'RagEvaluation' },
      'The job wrote no results to its S3 location. The emulator writes none for RAG evaluations.',
    ],
    [
      'the job evaluates own responses',
      { ownResponsesName: 'mine' },
      'The job wrote no results to its S3 location. The emulator writes none for responses of your own.',
    ],
  ])('should say why there are no results when %s', async (_case, job, text) => {
    renderJob([], job);

    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it('should say that the bucket is gone when the results cannot be found', async () => {
    mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.jobReport(JOB_ARN)]: { status: 404, body: errorBody('NoSuchBucket', 'No bucket') },
      [API.job(JOB_ARN)]: { body: { evaluationJob: createJob() } },
    });

    renderApp(PAGES.evaluation(JOB_ARN));

    expect(await screen.findByText(/bucket of the results no longer exists/)).toBeInTheDocument();
  });

  it('should not ask for results while the job runs', async () => {
    const fetchMock = renderJob([], { status: 'InProgress' });

    expect(await screen.findByText('Task type and metrics')).toBeInTheDocument();
    expect(screen.queryByText('Metrics summary')).toBeNull();
    const paths = fetchMock.mock.calls.map(([input]) => String(input));
    expect(paths.some((path) => path.includes('/report'))).toBe(false);
  });
});

describe('formatScore', () => {
  it.each([
    [0.00021876, '0.000219'],
    [1, '1'],
    [0, '0'],
    [null, 'Not scored'],
  ])('should show %s as %s', (score, expected) => {
    expect(formatScore(score)).toBe(expected);
  });
});
