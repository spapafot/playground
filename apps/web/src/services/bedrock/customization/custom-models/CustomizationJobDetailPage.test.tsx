import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  API,
  createJob,
  JOB_ARN,
  MODEL_ARN,
  MODEL_OPTIONS,
  NOVA_PRO_ID,
} from '../customization-test-data';

const PAGE = `/bedrock/custom-models/jobs/${encodeURIComponent(JOB_ARN)}`;

describe('CustomizationJobDetailPage', () => {
  it('should show a completed job with a link to its model and no Stop job', async () => {
    // Arrange
    mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.job(JOB_ARN)]: { body: { job: createJob() } },
    });

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'lc-job' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'lc-model' })).toHaveAttribute(
      'href',
      `/bedrock/custom-models/models/${encodeURIComponent(MODEL_ARN)}`,
    );
    expect(screen.getByText('Completed')).toBeInTheDocument();
    expect(screen.getByText('s3://lc-bucket/validation/data.jsonl')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Stop job' })).toBeNull();
    expect(document.title).toBe('000005aa1nj0 | Amazon Bedrock | us-east-1');
  });

  it('should stop a job that is in progress', async () => {
    // Arrange
    const user = userEvent.setup();
    const stopPath = `${API.job(JOB_ARN)}/stop`;
    const fetchMock = mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.job(JOB_ARN)]: { body: { job: createJob({ status: 'InProgress', endTime: null }) } },
      [`POST ${stopPath}`]: { status: 204 },
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('button', { name: 'Stop job' }));
    const dialog = await screen.findByRole('dialog', { name: 'Stop job lc-job?' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Stop job' }));

    // Assert
    expect(await screen.findByText('Stopping customization job lc-job.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', stopPath)).toHaveLength(1);
    expect(screen.queryByRole('link', { name: 'lc-model' })).toBeNull();
  });

  it('should show the failure message of a failed job', async () => {
    // Arrange
    const failureMessage = 'The training data could not be read.';
    mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.job(JOB_ARN)]: { body: { job: createJob({ status: 'Failed', failureMessage }) } },
    });

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByText('The job failed')).toBeVisible();
    expect(screen.getByText(failureMessage)).toBeVisible();
  });

  it('should show the key of the model and the network of the job', async () => {
    const kmsKeyArn = 'arn:aws:kms:us-east-1:000000000000:key/11111111-2222-3333-4444-555555555555';
    mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.job(JOB_ARN)]: {
        body: {
          job: createJob({
            kmsKeyArn,
            vpc: { subnetIds: ['subnet-1', 'subnet-2'], securityGroupIds: ['sg-1'] },
          }),
        },
      },
    });

    renderApp(PAGE);

    expect(await screen.findByText(kmsKeyArn)).toBeVisible();
    expect(screen.getByRole('heading', { name: 'VPC settings' })).toBeVisible();
    expect(screen.getByText('subnet-1, subnet-2')).toBeVisible();
  });

  it('should show the teacher and the logs of a distillation job, and no hyperparameters', async () => {
    mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.job(JOB_ARN)]: {
        body: {
          job: createJob({
            customizationType: 'DISTILLATION',
            distillation: {
              teacherModelIdentifier: `arn:aws:bedrock:us-east-1::foundation-model/${NOVA_PRO_ID}`,
              maxResponseLength: 2048,
            },
            trainingDataS3Uri: null,
            invocationLogs: {
              s3Uri: 's3://lc-bucket/logs/',
              usesResponses: true,
              metadataFilters: [
                { key: 'department', condition: 'equals', value: 'HR' },
                { key: 'team', condition: 'notEquals', value: 'lab' },
              ],
              matchesAnyFilter: false,
            },
          }),
        },
      },
    });

    renderApp(PAGE);

    expect(await screen.findByText('Nova Pro')).toBeVisible();
    expect(screen.getByText('Student model')).toBeInTheDocument();
    expect(screen.getByText('Prompt-response pairs')).toBeInTheDocument();
    expect(screen.getByText('department equals HR and team does not equal lab')).toBeVisible();
    expect(screen.queryByText('Training data')).toBeNull();
    expect(screen.queryByText('Hyperparameters')).toBeNull();
  });
});
