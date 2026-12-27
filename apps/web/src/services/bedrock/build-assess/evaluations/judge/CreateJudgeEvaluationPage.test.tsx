import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../../test/test-utils';
import {
  API,
  createEvaluationRoutes,
  NOVA_PRO_ID,
  PAGES,
  ROLE_ARN,
} from '../../build-assess-test-data';
import { fill, selectNovaPro } from '../form/evaluation-test-steps';

const CREATE_PATH = `${PAGES.evaluations}/create-judge`;
const DATASET_URI = 's3://lc-bucket/prompts.jsonl';
const INSTRUCTIONS = 'Rate how polite the answer is. {{prediction}}';

async function openForm() {
  const fetchMock = mockApi(createEvaluationRoutes());
  renderApp(CREATE_PATH);
  await screen.findByRole('textbox', { name: 'Evaluation name' });
  return fetchMock;
}

function fillLocations(): void {
  fill('Choose a prompt dataset S3 URI', DATASET_URI);
  fill('Evaluation results S3 URI', 's3://lc-bucket/results/');
}

describe('CreateJudgeEvaluationPage', () => {
  it('should send the evaluator, the chosen metrics and a custom metric with its scale', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = await openForm();

    // Act
    fill('Evaluation name', 'lc-judge');
    await selectNovaPro(user, 'Select model: Evaluator model');
    await selectNovaPro(user, 'Select model: Model to evaluate');
    await user.click(screen.getByRole('checkbox', { name: 'Harmfulness' }));
    await user.click(screen.getByRole('checkbox', { name: 'Correctness' }));
    await selectNovaPro(user, 'Select model: Evaluator model for custom metrics');
    await user.click(screen.getByRole('button', { name: 'Add custom metrics' }));
    fill('Metric name', 'Politeness');
    fill('Instructions', INSTRUCTIONS);
    await user.click(screen.getByRole('button', { name: 'Remove rating 2' }));
    fill('Value 1', '0');
    fill('Description 1', 'Rude');
    fillLocations();
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findByText('Evaluation job lc-eval created.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', API.jobs)).toEqual([
      {
        jobName: 'lc-judge',
        source: { type: 'model', modelIdentifier: NOVA_PRO_ID },
        datasets: [
          {
            taskType: 'Generation',
            name: 'prompts',
            s3Uri: DATASET_URI,
            metricNames: ['Builtin.Helpfulness', 'Builtin.Correctness', 'Politeness'],
          },
        ],
        evaluatorModelIdentifier: NOVA_PRO_ID,
        customMetrics: {
          evaluatorModelIdentifier: NOVA_PRO_ID,
          metrics: [
            {
              name: 'Politeness',
              instructions: INSTRUCTIONS,
              ratingScale: [{ definition: 'Rude', value: 0 }],
            },
          ],
        },
        outputS3Uri: 's3://lc-bucket/results/',
        roleArn: ROLE_ARN,
      },
    ]);
  });

  it('should send the source name instead of a model for own responses', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = await openForm();

    // Act
    await selectNovaPro(user, 'Select model: Evaluator model');
    await user.click(screen.getByRole('radio', { name: /Bring your own inference responses/ }));
    fill('Source name', 'my-model');
    fillLocations();
    await user.click(screen.getByRole('button', { name: 'Create' }));
    await screen.findByText('Evaluation job lc-eval created.');

    // Assert
    expect(getRequestBodies(fetchMock, 'POST', API.jobs)).toMatchObject([
      { source: { type: 'ownModelResponses', name: 'my-model' } },
    ]);
  });

  it('should count the metrics and choose a whole group at once', async () => {
    // Arrange
    const user = userEvent.setup();
    await openForm();
    expect(screen.getByRole('heading', { name: /Metrics ?\(2\/12\)/ })).toBeVisible();

    // Act
    await user.click(screen.getByRole('checkbox', { name: /^Quality/ }));

    // Assert
    expect(screen.getByRole('heading', { name: /Metrics ?\(10\/12\)/ })).toBeVisible();
    expect(screen.getByRole('checkbox', { name: 'Readability' })).toBeChecked();
  });

  it('should show what is missing and send nothing', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = await openForm();

    // Act
    await user.click(screen.getByRole('button', { name: 'Add custom metrics' }));
    fill('Instructions', 'Rate the answer.');
    fill('Value 1', 'low');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    const customMetric = within(screen.getByRole('group', { name: 'Custom metric 1' }));
    expect(screen.getByText('Select an evaluator model.')).toBeInTheDocument();
    expect(screen.getByText('Select a model.')).toBeInTheDocument();
    expect(
      screen.getByText('Select an evaluator model for the custom metrics.'),
    ).toBeInTheDocument();
    expect(
      customMetric.getByText('The instructions must contain {{prediction}}.'),
    ).toBeInTheDocument();
    expect(customMetric.getByText('Enter a number.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', API.jobs)).toHaveLength(0);
    expect(getRequestBodies(fetchMock, 'POST', API.serviceRoles)).toHaveLength(0);
  });
});
