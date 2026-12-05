import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  mockApi,
  type MockApiResponse,
  renderApp,
} from '../../../../test/test-utils';
import {
  API,
  createJob,
  JOB_ARN,
  MODEL_OPTIONS,
  NOVA_MICRO_ID,
  ROLE_ARN,
} from '../customization-test-data';

const PAGE = '/bedrock/custom-models/create-fine-tuning-job';

type User = ReturnType<typeof userEvent.setup>;

function mockCreateApi(
  createAnswer: MockApiResponse = {
    status: 201,
    body: { job: createJob({ status: 'InProgress' }) },
  },
) {
  return mockApi({
    [API.modelOptions]: { body: MODEL_OPTIONS },
    [API.buckets]: { body: { buckets: [{ name: 'lc-bucket', createdAt: null }] } },
    [`POST ${API.serviceRoles}`]: {
      status: 201,
      body: {
        role: {
          name: 'lc-customization-role',
          arn: ROLE_ARN,
          servicePrincipals: ['bedrock.amazonaws.com'],
          createdAt: null,
        },
      },
    },
    [API.serviceRoles]: { body: { roles: [] } },
    [`POST ${API.jobs}`]: createAnswer,
    [API.job(JOB_ARN)]: { body: { job: createJob() } },
  });
}

async function chooseNovaMicro(user: User): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Select model' }));
  const dialog = await screen.findByRole('dialog', { name: 'Select model' });
  // Claude 3 Haiku cannot be fine-tuned, so Anthropic is not offered
  expect(within(dialog).queryByRole('option', { name: 'Anthropic' })).toBeNull();
  await user.click(await within(dialog).findByRole('option', { name: 'Amazon' }));
  await user.click(within(dialog).getByRole('option', { name: /Nova Micro/ }));
  await user.click(within(dialog).getByRole('button', { name: 'Apply' }));
}

async function fillRequiredFields(user: User): Promise<void> {
  await chooseNovaMicro(user);
  await user.type(screen.getByPlaceholderText('Enter a model name'), 'lc-model');
  await user.type(screen.getByPlaceholderText('Enter a job name'), 'lc-job');
  await user.type(
    screen.getByRole('textbox', { name: 'Training data S3 location' }),
    's3://lc-bucket/train/data.jsonl',
  );
  await user.type(
    screen.getByRole('textbox', { name: 'Output data S3 location' }),
    's3://lc-bucket/output/',
  );
  const roleName = screen.getByRole('textbox', { name: 'Service role name' });
  await user.clear(roleName);
  await user.type(roleName, 'lc-customization-role');
}

describe('CreateFineTuningJobPage', () => {
  it('should refuse bad names, a bad S3 location and bad hyperparameters', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi();
    renderApp(PAGE);
    await user.type(await screen.findByPlaceholderText('Enter a model name'), 'lc--model');
    await user.type(screen.getByPlaceholderText('Enter a job name'), 'lc_job');
    await user.type(
      screen.getByRole('textbox', { name: 'Training data S3 location' }),
      'lc-bucket/train.jsonl',
    );
    await user.type(screen.getByRole('textbox', { name: 'Epochs' }), '0');
    await user.type(screen.getByRole('textbox', { name: 'Learning rate' }), 'fast');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create fine-tuning job' }));

    // Assert
    expect(screen.getByText('Select a source model.')).toBeInTheDocument();
    expect(
      screen.getByText(/starting with a letter or number, one separator at a time/),
    ).toBeVisible();
    expect(
      screen.getByText(/plus signs and periods, starting with a letter or number/),
    ).toBeVisible();
    expect(screen.getByText('Enter an S3 URI such as s3://bucket/path/.')).toBeInTheDocument();
    expect(screen.getByText('Enter a whole number from 1.')).toBeInTheDocument();
    expect(screen.getByText('Enter a positive number such as 0.00001.')).toBeInTheDocument();
    expect(screen.getByText('Enter the S3 location for the output data.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', API.jobs)).toHaveLength(0);
  });

  it('should create the service role, then the job with the filled hyperparameters, and open the job', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi();
    renderApp(PAGE);
    await screen.findByRole('heading', { level: 1, name: 'Create fine-tuning job' });
    await fillRequiredFields(user);
    await user.type(
      screen.getByRole('textbox', { name: 'Validation data S3 location' }),
      's3://lc-bucket/validation/data.jsonl',
    );
    await user.type(screen.getByRole('textbox', { name: 'Epochs' }), '2');
    await user.type(screen.getByRole('textbox', { name: 'Learning rate' }), '0.00001');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create fine-tuning job' }));

    // Assert
    expect(await screen.findByText('Fine-tuning job lc-job created.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', API.serviceRoles)).toEqual([
      { roleName: 'lc-customization-role' },
    ]);
    expect(getRequestBodies(fetchMock, 'POST', API.jobs)).toEqual([
      {
        jobName: 'lc-job',
        customModelName: 'lc-model',
        baseModelIdentifier: NOVA_MICRO_ID,
        roleArn: ROLE_ARN,
        trainingDataS3Uri: 's3://lc-bucket/train/data.jsonl',
        validationDataS3Uri: 's3://lc-bucket/validation/data.jsonl',
        outputDataS3Uri: 's3://lc-bucket/output/',
        hyperParameters: { epochCount: '2', learningRate: '0.00001' },
      },
    ]);
    expect(await screen.findByRole('heading', { level: 1, name: 'lc-job' })).toBeVisible();
  });

  it('should not create the role again when a retry follows a failed create', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi({
      status: 409,
      body: errorBody('ConflictException', 'a model customization job named lc-job already exists'),
    });
    renderApp(PAGE);
    await screen.findByRole('heading', { level: 1, name: 'Create fine-tuning job' });
    await fillRequiredFields(user);
    await user.click(screen.getByRole('button', { name: 'Create fine-tuning job' }));
    expect(await screen.findByText(/already exists/)).toBeVisible();

    // Act
    await user.click(screen.getByRole('button', { name: 'Create fine-tuning job' }));

    // Assert
    expect(getRequestBodies(fetchMock, 'POST', API.jobs)).toHaveLength(2);
    expect(getRequestBodies(fetchMock, 'POST', API.serviceRoles)).toHaveLength(1);
    expect((getRequestBodies(fetchMock, 'POST', API.jobs)[1] as { roleArn: string }).roleArn).toBe(
      ROLE_ARN,
    );
  });
});
