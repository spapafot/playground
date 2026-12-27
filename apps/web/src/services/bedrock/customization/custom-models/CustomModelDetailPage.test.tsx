import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  API,
  createCustomModel,
  JOB_ARN,
  MODEL_ARN,
  MODEL_OPTIONS,
} from '../customization-test-data';

const PAGE = `/bedrock/custom-models/models/${encodeURIComponent(MODEL_ARN)}`;

describe('CustomModelDetailPage', () => {
  it('should show the model with its job, data and hyperparameters in order', async () => {
    // Arrange
    mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.model(MODEL_ARN)]: { body: { customModel: createCustomModel() } },
    });

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'lc-model' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'lc-job' })).toHaveAttribute(
      'href',
      `/bedrock/custom-models/jobs/${encodeURIComponent(JOB_ARN)}`,
    );
    expect(await screen.findByText('Nova Micro')).toBeInTheDocument();
    expect(screen.getByText('s3://lc-bucket/train/data.jsonl')).toBeInTheDocument();
    const labels = screen
      .getAllByText(/^(Epochs|Learning rate)$/)
      .map((label) => label.textContent);
    expect(labels).toEqual(['Epochs', 'Learning rate']);
    expect(screen.queryByRole('button', { name: /playground/i })).toBeNull();
  });

  it('should delete the model and return to the list', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.model(MODEL_ARN)]: { body: { customModel: createCustomModel() } },
      [`DELETE ${API.model(MODEL_ARN)}`]: { status: 204 },
      [API.models]: { body: { customModels: [] } },
      [API.jobs]: { body: { jobs: [] } },
      [API.copyJobs]: { body: { copyJobs: [] } },
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete custom model?' });
    await user.type(within(dialog).getByRole('textbox'), 'delete');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Custom model lc-model deleted.')).toBeVisible();
    expect(await screen.findByText('No models')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', API.model(MODEL_ARN))).toHaveLength(1);
  });

  it('should say when the model does not exist', async () => {
    // Arrange
    mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.model(MODEL_ARN)]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'Custom model not found.'),
      },
    });

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByText('Custom model not found')).toBeVisible();
    expect(screen.getByText(/000007aa1nj0 does not exist in the emulator/)).toBeVisible();
  });

  it('should name the source of a copy instead of a job and its data', async () => {
    mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.model(MODEL_ARN)]: {
        body: {
          customModel: createCustomModel({
            name: 'lc-copy',
            customizationType: 'IMPORTED',
            copiedFromArn: `${MODEL_ARN}x`,
            jobArn: null,
            jobName: null,
          }),
        },
      },
    });

    renderApp(PAGE);

    expect(await screen.findByRole('link', { name: '000007aa1nj0x' })).toHaveAttribute(
      'href',
      `/bedrock/custom-models/models/${encodeURIComponent(`${MODEL_ARN}x`)}`,
    );
    expect(screen.getByText('Copied from')).toBeInTheDocument();
    expect(screen.queryByText('Hyperparameters')).toBeNull();
    expect(screen.getByRole('button', { name: 'Copy' })).toBeVisible();
  });
});
