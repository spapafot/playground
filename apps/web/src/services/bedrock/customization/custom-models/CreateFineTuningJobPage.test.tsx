import { screen, waitFor } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  countNewRoles,
  nameNewRole,
  NEW_ROLE_ARN,
  NEW_ROLE_KEPT_TEXT,
  NEW_ROLE_ROUTES,
} from '../../components/bedrock-component-test-utils';
import { API, NOVA_MICRO_ID, ROLE_ARN } from '../customization-test-data';
import { chooseVpc, createJobRoutes, fill, selectModel } from '../form/customization-test-steps';

const PAGE = '/bedrock/custom-models/create-fine-tuning-job';
const TITLE = 'Create Fine-tuning job';
const NOVA_MICRO = { button: 'Select model', provider: 'Amazon', model: /Nova Micro/ };

async function openForm(): Promise<void> {
  renderApp(PAGE);
  await screen.findByRole('heading', { level: 1, name: TITLE });
}

async function fillRequiredFields(user: UserEvent): Promise<void> {
  await selectModel(user, NOVA_MICRO);
  fill('Job name', 'lc-job');
  fill('Fine-tuned model name', 'lc-model');
  fill('Training data S3 location', 's3://lc-bucket/train/data.jsonl');
  fill('Output data S3 location', 's3://lc-bucket/output/');
  fill('Service role name', 'lc-customization-role');
}

describe('CreateFineTuningJobPage', () => {
  it('should suggest names and show the hyperparameters of the chosen model', async () => {
    const user = userEvent.setup();
    mockApi(createJobRoutes());
    await openForm();

    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Job name' }).value).toMatch(
      /^fine-tuning-job-/,
    );
    expect(screen.getByText('Select a source model to display hyperparameters')).toBeVisible();
    expect(screen.queryByRole('textbox', { name: 'Validation dataset S3 location' })).toBeNull();

    await selectModel(user, NOVA_MICRO);

    expect(screen.getByRole('textbox', { name: 'Epochs' })).toHaveValue('2');
    expect(screen.getByRole('textbox', { name: 'Batch size' })).toBeDisabled();
    expect(screen.getByRole('textbox', { name: 'Learning rate warmup steps' })).toHaveValue('10');
    expect(screen.getByRole('textbox', { name: 'Validation dataset S3 location' })).toBeVisible();
  });

  it('should name what is wrong and send nothing', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(createJobRoutes());
    await openForm();
    fill('Job name', 'lc_job');
    fill('Fine-tuned model name', 'lc--model');
    fill('Training data S3 location', 'lc-bucket/train.jsonl');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create job' }));

    // Assert
    expect(screen.getByText('Select a source model.')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Job name' })).toBeInvalid();
    expect(screen.getByRole('textbox', { name: 'Fine-tuned model name' })).toBeInvalid();
    expect(screen.getByText('Enter an S3 URI such as s3://bucket/path/.')).toBeInTheDocument();
    expect(screen.getByText('Enter the S3 location for the output data.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', API.serviceRoles)).toHaveLength(0);
    expect(getRequestBodies(fetchMock, 'POST', API.jobs)).toHaveLength(0);
  });

  it('should create the role, then the job with all it was given, and open the job', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(createJobRoutes());
    await openForm();
    await fillRequiredFields(user);
    fill('Validation dataset S3 location', 's3://lc-bucket/validation/data.jsonl');
    fill('Epochs', '3');
    await chooseVpc(user);

    // Act
    await user.click(screen.getByRole('button', { name: 'Create job' }));

    // Assert
    expect(await screen.findByText('Fine-tuning job lc-job created.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', API.serviceRoles)).toEqual([
      { roleName: 'lc-customization-role' },
    ]);
    expect(getRequestBodies(fetchMock, 'POST', API.jobs)).toEqual([
      {
        customizationType: 'FINE_TUNING',
        jobName: 'lc-job',
        customModelName: 'lc-model',
        baseModelIdentifier: NOVA_MICRO_ID,
        roleArn: ROLE_ARN,
        trainingDataS3Uri: 's3://lc-bucket/train/data.jsonl',
        validationDataS3Uri: 's3://lc-bucket/validation/data.jsonl',
        outputDataS3Uri: 's3://lc-bucket/output/',
        hyperParameters: {
          epochCount: '3',
          batchSize: '1',
          learningRate: '0.00001',
          learningRateWarmupSteps: '10',
        },
        vpc: { subnetIds: ['subnet-1'], securityGroupIds: ['sg-1'] },
      },
    ]);
    expect(await screen.findByRole('heading', { level: 1, name: 'lc-job' })).toBeVisible();
  });

  it('should open the closed VPC section when its subnets are missing', async () => {
    const user = userEvent.setup();
    mockApi(createJobRoutes());
    await openForm();
    const section = screen.getByRole('button', { name: /VPC settings/ });
    await user.click(section);
    await user.click(screen.getByRole('button', { name: /^VPC No VPC/ }));
    await user.click(await screen.findByRole('option', { name: /lc-vpc/ }));
    await user.click(section);
    expect(section).toHaveAttribute('aria-expanded', 'false');

    await user.click(screen.getByRole('button', { name: 'Create job' }));

    expect(section).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Choose at least one subnet.')).toBeInTheDocument();

    // The correction must not close the section below the cursor
    await user.click(screen.getByRole('button', { name: /^VPC lc-vpc|^VPC .*lc-vpc/ }));
    await user.click(await screen.findByRole('option', { name: /No VPC/ }));

    expect(screen.queryByText('Choose at least one subnet.')).toBeNull();
    expect(section).toHaveAttribute('aria-expanded', 'true');
  });

  it('should keep the new role of a job that was created but not read', async () => {
    // Arrange
    const user = userEvent.setup();
    const failure = 'The customization job was created, but it could not be read afterwards: No.';
    const fetchMock = mockApi({
      ...createJobRoutes({ status: 500, body: errorBody('InternalError', failure) }),
      ...NEW_ROLE_ROUTES,
    });
    await openForm();
    await fillRequiredFields(user);
    await nameNewRole(user);

    // Act
    await user.click(screen.getByRole('button', { name: 'Create job' }));

    // Assert
    expect((await screen.findAllByText(`${failure} ${NEW_ROLE_KEPT_TEXT}`))[0]).toBeVisible();
    expect(countNewRoles(fetchMock)).toEqual({ made: 1, deleted: 0 });
  });

  it('should delete the new role again when the job is refused', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...createJobRoutes({
        status: 409,
        body: errorBody('ConflictException', 'a job named lc-job already exists'),
      }),
      ...NEW_ROLE_ROUTES,
    });
    await openForm();
    await fillRequiredFields(user);
    await nameNewRole(user);
    await user.click(screen.getByRole('button', { name: 'Create job' }));
    // The form's error text and the live region that reads it out
    expect((await screen.findAllByText(/already exists/))[0]).toBeVisible();

    // Act
    await user.click(screen.getByRole('button', { name: 'Create job' }));

    // Assert
    await waitFor(() => expect(countNewRoles(fetchMock)).toEqual({ made: 2, deleted: 2 }));
    expect(getRequestBodies(fetchMock, 'POST', API.jobs)).toHaveLength(2);
    expect(getRequestBodies(fetchMock, 'POST', API.jobs)[1]).toMatchObject({
      roleArn: NEW_ROLE_ARN,
    });
  });
});
