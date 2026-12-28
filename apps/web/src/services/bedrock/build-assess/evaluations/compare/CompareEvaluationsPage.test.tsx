import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../../../test/test-utils';
import { compareEvaluationsOf } from '../../build-assess-paths';
import {
  API,
  createJob,
  createJobSummary,
  createResult,
  JOB_ARN,
  MODEL_OPTIONS,
  PAGES,
} from '../../build-assess-test-data';

const OTHER_ARN = 'arn:aws:bedrock:us-east-1:000000000000:evaluation-job/00000other';
const COMPARE_PAGE = compareEvaluationsOf([JOB_ARN, OTHER_ARN]);

function accuracy(average: number) {
  return { metricName: 'Builtin.Accuracy', average, scoredCount: 1, unscoredMessage: null };
}

const COMPARE_ROUTES = {
  [API.modelOptions]: { body: MODEL_OPTIONS },
  [API.job(JOB_ARN)]: { body: { evaluationJob: createJob() } },
  [API.job(OTHER_ARN)]: {
    body: { evaluationJob: createJob({ arn: OTHER_ARN, name: 'lc-other' }) },
  },
  [API.jobReport(JOB_ARN)]: {
    body: { report: { results: [createResult({ metrics: [accuracy(0.5)] })] } },
  },
  [API.jobReport(OTHER_ARN)]: {
    body: { report: { results: [createResult({ metrics: [accuracy(0.75)] })] } },
  },
};

describe('CompareEvaluationsPage', () => {
  it('should compare two completed jobs that were selected in the list', async () => {
    // Arrange
    const user = userEvent.setup();
    const running = createJobSummary({ arn: `${JOB_ARN}x`, name: 'lc-run', status: 'InProgress' });
    const other = createJobSummary({ arn: OTHER_ARN, name: 'lc-other' });
    mockApi({
      ...COMPARE_ROUTES,
      [API.modelJobs]: { body: { evaluationJobs: [createJobSummary(), other, running] } },
    });
    renderApp(PAGES.evaluations);

    // Act
    await user.click(await screen.findByRole('checkbox', { name: 'Select lc-eval' }));
    const compare = screen.getByRole('button', { name: 'Compare' });
    expect(compare).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: 'Select lc-run' }));
    expect(compare).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: 'Select lc-run' }));
    await user.click(screen.getByRole('checkbox', { name: 'Select lc-other' }));
    await user.click(compare);

    // Assert
    const table = await screen.findByRole('table', { name: 'Metrics comparison' });
    expect(within(table).getByRole('columnheader', { name: 'lc-eval' })).toBeInTheDocument();
    expect(within(table).getAllByRole('row')[1]).toHaveTextContent(
      /Accuracy.*0\.50.*0\.75.*\+0\.25/,
    );
    expect(screen.getByRole('link', { name: 'lc-other' })).toHaveAttribute(
      'href',
      PAGES.evaluation(OTHER_ARN),
    );
  });

  it('should say which evaluation no longer exists', async () => {
    mockApi({
      ...COMPARE_ROUTES,
      [API.job(OTHER_ARN)]: { status: 404, body: errorBody('ResourceNotFoundException', 'Gone') },
      [API.jobReport(OTHER_ARN)]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'Gone'),
      },
    });

    renderApp(COMPARE_PAGE);

    expect(
      await screen.findByText(`Evaluation job ${OTHER_ARN} does not exist in the emulator.`),
    ).toBeInTheDocument();
  });

  it('should ask for two evaluations when the address names one', async () => {
    mockApi(COMPARE_ROUTES);

    renderApp(compareEvaluationsOf([JOB_ARN]));

    expect(await screen.findByText('Choose two evaluations')).toBeInTheDocument();
  });
});
