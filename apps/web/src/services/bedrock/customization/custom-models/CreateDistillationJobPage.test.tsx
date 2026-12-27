import { fireEvent, screen, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { API, NOVA_MICRO_ID, NOVA_PRO_ID, ROLE_ARN } from '../customization-test-data';
import { createJobRoutes, fill, selectModel } from '../form/customization-test-steps';

const PAGE = '/bedrock/custom-models/create-distillation-job';

async function openForm() {
  const fetchMock = mockApi(createJobRoutes());
  renderApp(PAGE);
  await screen.findByRole('heading', { level: 1, name: 'Create Distillation job' });
  return fetchMock;
}

async function selectTeacher(user: UserEvent): Promise<void> {
  await selectModel(user, {
    button: 'Select Teacher Model',
    provider: 'Amazon',
    model: /Nova Pro/,
  });
}

async function fillRequiredFields(user: UserEvent): Promise<void> {
  fill('Job name', 'lc-job');
  fill('Distilled model name', 'lc-model');
  await selectTeacher(user);
  await user.click(screen.getByRole('button', { name: /Select a student model/ }));
  await user.click(await screen.findByRole('option', { name: 'Nova Micro' }));
  fill('Output data S3 location', 's3://lc-bucket/output/');
  fill('Service role name', 'lc-customization-role');
}

describe('CreateDistillationJobPage', () => {
  it('should offer students and the response length only after a teacher was chosen', async () => {
    const user = userEvent.setup();
    await openForm();

    expect(screen.getByText('No teacher model selected')).toBeInTheDocument();
    expect(screen.getByRole('spinbutton', { name: 'Max response length' })).toBeDisabled();

    await selectTeacher(user);

    expect(screen.queryByText('No teacher model selected')).toBeNull();
    expect(screen.getByRole('spinbutton', { name: 'Max response length' })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: /Select a student model/ }));
    expect(await screen.findAllByRole('option')).toHaveLength(1);
  });

  it('should distill from a dataset', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = await openForm();
    await fillRequiredFields(user);
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Max response length' }), {
      target: { value: '2048' },
    });
    fill('Input dataset S3 location', 's3://lc-bucket/prompts.jsonl');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create job' }));

    // Assert
    expect(await screen.findByText('Distillation job lc-job created.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', API.jobs)).toEqual([
      {
        jobName: 'lc-job',
        customModelName: 'lc-model',
        customizationType: 'DISTILLATION',
        baseModelIdentifier: NOVA_MICRO_ID,
        teacherModelIdentifier: NOVA_PRO_ID,
        maxResponseLength: 2048,
        roleArn: ROLE_ARN,
        outputDataS3Uri: 's3://lc-bucket/output/',
        trainingData: { s3Uri: 's3://lc-bucket/prompts.jsonl' },
      },
    ]);
  });

  it('should distill from invocation logs with filters', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = await openForm();
    await fillRequiredFields(user);
    await user.click(screen.getByRole('radio', { name: /Provide access to invocation logs/ }));
    fill('S3 location to access logs', 's3://lc-bucket/logs/');
    const addFilter = screen.getByRole('button', { name: 'Add filters for request metadata' });
    await user.click(addFilter);
    await user.click(addFilter);
    await user.click(screen.getByRole('button', { name: 'Create job' }));
    expect(screen.getAllByText('Enter a key.')).toHaveLength(2);

    // Act
    await user.click(screen.getByRole('button', { name: 'Remove filter 1' }));
    const filter = within(screen.getByRole('group', { name: 'Filter 1' }));
    fireEvent.change(filter.getByRole('textbox', { name: 'Key' }), { target: { value: 'team' } });
    fireEvent.change(filter.getByRole('textbox', { name: 'Value' }), { target: { value: 'lab' } });
    await user.click(filter.getByRole('button', { name: /Condition/ }));
    await user.click(await screen.findByRole('option', { name: 'Not Equals To' }));
    await user.click(screen.getByRole('radio', { name: /Read prompt-response pairs/ }));
    await user.click(screen.getByRole('button', { name: 'Create job' }));

    // Assert
    expect(await screen.findByText('Distillation job lc-job created.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', API.jobs)).toMatchObject([
      {
        trainingData: {
          invocationLogs: {
            s3Uri: 's3://lc-bucket/logs/',
            usesResponses: true,
            metadataFilters: [{ key: 'team', condition: 'notEquals', value: 'lab' }],
          },
        },
      },
    ]);
  });
});
