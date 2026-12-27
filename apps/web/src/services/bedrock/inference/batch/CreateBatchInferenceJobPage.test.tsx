import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  countNewRoles,
  nameNewRole,
  NEW_ROLE_KEPT_TEXT,
  NEW_ROLE_ROUTES,
  openInferenceSelect,
} from '../../components/bedrock-component-test-utils';
import { API, createJob, JOB_ID, MODEL_OPTIONS, NOVA_PRO_ID } from '../inference-test-data';

const PAGE = '/bedrock/batch-inference/create';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-batch-role';

function mockCreateApi(routes: Parameters<typeof mockApi>[0] = {}) {
  const job = createJob({ status: 'Submitted', records: null });
  return mockApi({
    [API.modelOptions]: { body: MODEL_OPTIONS },
    [API.buckets]: { body: { buckets: [{ name: 'lc-bucket', createdAt: null }] } },
    [`POST ${API.serviceRoles}`]: {
      status: 201,
      body: {
        role: {
          name: 'lc-batch-role',
          arn: ROLE_ARN,
          servicePrincipals: ['bedrock.amazonaws.com'],
          createdAt: null,
        },
      },
    },
    [`POST ${API.jobs}`]: { status: 201, body: { job } },
    [API.job(JOB_ID)]: { body: { job: createJob() } },
    ...routes,
  });
}

async function chooseNovaPro(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Select model' }));
  const dialog = await screen.findByRole('dialog', { name: 'Select model' });
  await user.click(await within(dialog).findByRole('option', { name: 'Amazon' }));
  await user.click(within(dialog).getByRole('option', { name: /Nova Pro/ }));
  // The newest models run only through an inference profile, so the modal offers both
  await openInferenceSelect(user, dialog);
  expect(within(dialog).getByRole('option', { name: /US Nova Pro/ })).toBeInTheDocument();
  await user.click(within(dialog).getByRole('option', { name: /On-demand/ }));
  await user.click(within(dialog).getByRole('button', { name: 'Apply' }));
}

describe('CreateBatchInferenceJobPage', () => {
  it('should refuse an input folder, a bad job name and a short timeout', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi();
    renderApp(PAGE);
    await user.type(await screen.findByPlaceholderText('Enter a job name'), 'lc_job');
    await user.type(
      screen.getByRole('textbox', { name: 'Input data S3 location' }),
      's3://lc-bucket/in/',
    );
    await user.type(screen.getByRole('spinbutton', { name: 'Timeout in hours' }), '12');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create batch inference job' }));

    // Assert
    expect(
      screen.getByText('Enter the S3 URI of a .jsonl file: the emulator does not read folders.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Enter a whole number of hours from 24 to 168.')).toBeInTheDocument();
    expect(screen.getByText('Select a model.')).toBeInTheDocument();
    expect(screen.getByText('Enter the S3 location for the output data.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', API.jobs)).toHaveLength(0);
  });

  it('should show a refused job above the buttons and delete the new role again', async () => {
    // Arrange
    const user = userEvent.setup();
    const refusal = 'A job with this name already exists.';
    const fetchMock = mockCreateApi({
      [`POST ${API.jobs}`]: { status: 409, body: errorBody('ConflictException', refusal) },
      ...NEW_ROLE_ROUTES,
    });
    renderApp(PAGE);
    await user.type(await screen.findByPlaceholderText('Enter a job name'), 'lc-batch-job');
    await chooseNovaPro(user);
    await user.type(
      screen.getByRole('textbox', { name: 'Input data S3 location' }),
      's3://lc-bucket/in/records.jsonl',
    );
    await user.type(
      screen.getByRole('textbox', { name: 'Output data S3 location' }),
      's3://lc-bucket/out/',
    );
    await nameNewRole(user);

    // Act
    await user.click(screen.getByRole('button', { name: 'Create batch inference job' }));

    // Assert
    // The form's error text and the live region that reads it out
    expect((await screen.findAllByText(refusal))[0]).toBeVisible();
    expect(screen.queryByText(/^Failed to create/)).not.toBeInTheDocument();
    expect(countNewRoles(fetchMock)).toEqual({ made: 1, deleted: 1 });
  });

  it('should keep the new role of a job that was created but not read', async () => {
    // Arrange
    const user = userEvent.setup();
    const failure = 'The batch inference job was created, but it could not be read afterwards: No.';
    const fetchMock = mockCreateApi({
      [`POST ${API.jobs}`]: { status: 500, body: errorBody('InternalError', failure) },
      ...NEW_ROLE_ROUTES,
    });
    renderApp(PAGE);
    await user.type(await screen.findByPlaceholderText('Enter a job name'), 'lc-batch-job');
    await chooseNovaPro(user);
    await user.type(
      screen.getByRole('textbox', { name: 'Input data S3 location' }),
      's3://lc-bucket/in/records.jsonl',
    );
    await user.type(
      screen.getByRole('textbox', { name: 'Output data S3 location' }),
      's3://lc-bucket/out/',
    );
    await nameNewRole(user);

    // Act
    await user.click(screen.getByRole('button', { name: 'Create batch inference job' }));

    // Assert
    expect((await screen.findAllByText(`${failure} ${NEW_ROLE_KEPT_TEXT}`))[0]).toBeVisible();
    expect(countNewRoles(fetchMock)).toEqual({ made: 1, deleted: 0 });
  });

  it('should create the service role, then the job, and open the job', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi();
    renderApp(PAGE);
    await user.type(await screen.findByPlaceholderText('Enter a job name'), 'lc-batch-job');
    await chooseNovaPro(user);
    await user.click(screen.getByRole('radio', { name: /Converse/ }));
    await user.type(screen.getByRole('spinbutton', { name: 'Timeout in hours' }), '48');
    await user.type(
      screen.getByRole('textbox', { name: 'Input data S3 location' }),
      's3://lc-bucket/in/records.jsonl',
    );
    const browseButtons = screen.getAllByRole('button', { name: 'Browse S3' });
    await user.click(browseButtons[1] as HTMLElement);
    const browser = await screen.findByRole('dialog', { name: 'Choose an S3 bucket' });
    await user.click(await within(browser).findByRole('radio', { name: 'lc-bucket' }));
    await user.click(within(browser).getByRole('button', { name: 'Choose' }));
    const roleName = screen.getByRole('textbox', { name: 'Service role name' });
    await user.clear(roleName);
    await user.type(roleName, 'lc-batch-role');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create batch inference job' }));

    // Assert
    expect(await screen.findByText('Batch inference job lc-batch-job created.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', API.serviceRoles)).toEqual([
      { roleName: 'lc-batch-role' },
    ]);
    expect(getRequestBodies(fetchMock, 'POST', API.jobs)).toEqual([
      {
        jobName: 'lc-batch-job',
        modelId: NOVA_PRO_ID,
        invocationType: 'Converse',
        inputS3Uri: 's3://lc-bucket/in/records.jsonl',
        outputS3Uri: 's3://lc-bucket/',
        roleArn: ROLE_ARN,
        timeoutHours: 48,
      },
    ]);
    expect(await screen.findByRole('heading', { level: 1, name: 'lc-batch-job' })).toBeVisible();
  });
});
