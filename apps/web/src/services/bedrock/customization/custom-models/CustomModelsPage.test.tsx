import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  API,
  createCopyJob,
  createCustomModel,
  createJob,
  JOB_ARN,
  MODEL_ARN,
  MODEL_OPTIONS,
} from '../customization-test-data';
import type {
  CustomizationJobSummary,
  CustomModelSummary,
  ModelCopyJob,
} from '../customization-types';

const PAGE = '/bedrock/custom-models';

interface Lists {
  models?: CustomModelSummary[];
  jobs?: CustomizationJobSummary[];
  copyJobs?: ModelCopyJob[];
}

function listRoutes({ models = [], jobs = [], copyJobs = [] }: Lists) {
  return {
    [API.modelOptions]: { body: MODEL_OPTIONS },
    [API.models]: { body: { customModels: models } },
    [API.jobs]: { body: { jobs } },
    [API.copyJobs]: { body: { copyJobs } },
  };
}

async function openAction(user: ReturnType<typeof userEvent.setup>, model: string, action: string) {
  await user.click(await screen.findByRole('radio', { name: `Select ${model}` }));
  await user.click(screen.getByRole('button', { name: 'Actions' }));
  await user.click(screen.getByRole('menuitem', { name: action }));
}

describe('CustomModelsPage', () => {
  it('should show the empty state without the parts that the emulator does not have', async () => {
    mockApi(listRoutes({}));

    renderApp(PAGE);

    expect(await screen.findByText('Create your first model to get started.')).toBeVisible();
    expect(screen.getAllByRole('button', { name: 'Create' })).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Setup inference' })).toBeNull();
    expect(screen.queryByText(/Reinforcement fine-tuning/)).toBeNull();
    expect(screen.getByText('Customization techniques')).toBeVisible();
    expect(screen.getByText(/no longer be able to access Continued pre-training/)).toBeVisible();
    expect(document.title).toBe('Custom models | Amazon Bedrock | us-east-1');
  });

  it('should open the fine-tuning form from the Create menu', async () => {
    const user = userEvent.setup();
    mockApi(listRoutes({ models: [createCustomModel()], jobs: [createJob()] }));
    renderApp(PAGE);
    await screen.findByRole('link', { name: 'lc-model' });

    await user.click(screen.getByRole('button', { name: 'Create' }));
    await user.click(screen.getByRole('menuitem', { name: 'Supervised fine-tuning job' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: /fine-tuning job/i }),
    ).toBeVisible();
  });

  it('should list a model and its job in one row with links to both', async () => {
    mockApi(listRoutes({ models: [createCustomModel()], jobs: [createJob()] }));

    renderApp(PAGE);

    const link = await screen.findByRole('link', { name: 'lc-model' });
    expect(link).toHaveAttribute('href', `${PAGE}/models/${encodeURIComponent(MODEL_ARN)}`);
    expect(screen.getByRole('link', { name: 'lc-job' })).toHaveAttribute(
      'href',
      `${PAGE}/jobs/${encodeURIComponent(JOB_ARN)}`,
    );
    const row = screen.getByRole('row', { name: /lc-model/ });
    await waitFor(() =>
      expect(row).toHaveTextContent(
        /Active.*lc-job.*Completed.*Nova Micro.*Supervised fine-tuning/,
      ),
    );
  });

  it('should only name the model of a running job and of a deleted model', async () => {
    const running = createJob({
      arn: `${JOB_ARN}-running`,
      name: 'lc-running',
      status: 'InProgress',
      customModelArn: `${MODEL_ARN}-running`,
      customModelName: 'lc-running-model',
    });
    mockApi(listRoutes({ jobs: [running, createJob()] }));

    renderApp(PAGE);

    expect(await screen.findByRole('row', { name: /lc-running-model/ })).toHaveTextContent(
      'In progress',
    );
    expect(screen.queryByRole('link', { name: 'lc-running-model' })).toBeNull();
    expect(screen.getByRole('row', { name: /lc-model/ })).toHaveTextContent('Completed');
    expect(screen.queryByRole('link', { name: 'lc-model' })).toBeNull();
  });

  it('should show a running copy as copying', async () => {
    mockApi(listRoutes({ copyJobs: [createCopyJob({ status: 'InProgress' })] }));

    renderApp(PAGE);

    expect(await screen.findByRole('row', { name: /lc-copy/ })).toHaveTextContent(/Copying.*Copy/);
  });

  it('should stop the selected job only while it is in progress', async () => {
    // Arrange
    const user = userEvent.setup();
    const stopPath = `${API.job(JOB_ARN)}/stop`;
    const done = createJob({ arn: `${JOB_ARN}-done`, name: 'lc-done', customModelName: 'lc-old' });
    const fetchMock = mockApi({
      ...listRoutes({ jobs: [createJob({ status: 'InProgress', endTime: null }), done] }),
      [`POST ${stopPath}`]: { status: 204 },
    });
    renderApp(PAGE);

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Select lc-old' }));
    expect(screen.getByRole('button', { name: 'Stop Job' })).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: 'Select lc-model' }));
    await user.click(screen.getByRole('button', { name: 'Stop Job' }));
    const dialog = await screen.findByRole('dialog', { name: 'Stop job lc-job?' });
    await user.click(within(dialog).getByRole('button', { name: 'Stop job' }));

    // Assert
    expect(await screen.findByText('Stopping customization job lc-job.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', stopPath)).toHaveLength(1);
  });

  it('should delete the selected model after the typed confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...listRoutes({ models: [createCustomModel()], jobs: [createJob()] }),
      [`DELETE ${API.model(MODEL_ARN)}`]: { status: 204 },
    });
    renderApp(PAGE);
    await openAction(user, 'lc-model', 'Delete');
    const dialog = await screen.findByRole('dialog', { name: 'Delete custom model?' });
    await user.type(within(dialog).getByRole('textbox'), 'delete');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Custom model lc-model deleted.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', API.model(MODEL_ARN))).toHaveLength(1);
  });

  describe('Copy', () => {
    it('should copy the selected model under a new name with its own key', async () => {
      // Arrange
      const user = userEvent.setup();
      const kmsKeyArn =
        'arn:aws:kms:us-east-1:000000000000:key/11111111-2222-3333-4444-555555555555';
      const fetchMock = mockApi({
        ...listRoutes({ models: [createCustomModel()], jobs: [createJob()] }),
        [`POST ${API.copy(MODEL_ARN)}`]: { status: 201, body: { copyJob: createCopyJob() } },
      });
      renderApp(PAGE);
      await openAction(user, 'lc-model', 'Copy');
      const dialog = within(await screen.findByRole('dialog', { name: 'Copy model' }));

      // Act
      await user.click(dialog.getByRole('button', { name: 'Copy model' }));
      expect(dialog.getByText('Enter a model name.')).toBeInTheDocument();
      await user.type(dialog.getByRole('textbox', { name: 'Model name' }), 'lc-copy');
      await user.click(dialog.getByRole('checkbox', { name: 'KMS key selection' }));
      await user.click(dialog.getByRole('button', { name: 'Copy model' }));
      expect(dialog.getByText('Choose a key or enter its ARN.')).toBeInTheDocument();
      await user.type(dialog.getByRole('combobox', { name: 'Choose an AWS KMS key' }), kmsKeyArn);
      await user.click(dialog.getByRole('button', { name: 'Copy model' }));

      // Assert
      expect(await screen.findByText('Copying lc-model to lc-copy.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', API.copy(MODEL_ARN))).toEqual([
        { targetModelName: 'lc-copy', kmsKeyArn },
      ]);
    });

    it('should keep the dialog open with the reason when the name is taken', async () => {
      const user = userEvent.setup();
      mockApi({
        ...listRoutes({ models: [createCustomModel()], jobs: [createJob()] }),
        [`POST ${API.copy(MODEL_ARN)}`]: {
          status: 400,
          body: errorBody('ValidationException', 'targetModelName lc-model is already used'),
        },
      });
      renderApp(PAGE);
      await openAction(user, 'lc-model', 'Copy');
      const dialog = within(await screen.findByRole('dialog', { name: 'Copy model' }));

      await user.type(dialog.getByRole('textbox', { name: 'Model name' }), 'lc-model');
      await user.click(dialog.getByRole('button', { name: 'Copy model' }));

      expect(await dialog.findByText(/lc-model is already used/)).toBeInTheDocument();
    });
  });
});
