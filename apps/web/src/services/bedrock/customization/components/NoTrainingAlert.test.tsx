import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../../test/test-utils';
import {
  API,
  createCustomModel,
  createJob,
  JOB_ARN,
  MODEL_ARN,
  MODEL_OPTIONS,
} from '../customization-test-data';

describe('NoTrainingAlert', () => {
  it.each([
    ['fine-tuning form', 'create-fine-tuning-job'],
    ['distillation form', 'create-distillation-job'],
    ['page of a job', `jobs/${encodeURIComponent(JOB_ARN)}`],
    ['page of a custom model', `models/${encodeURIComponent(MODEL_ARN)}`],
  ])('should say on the %s that the emulator trains nothing', async (_page, path) => {
    // Arrange
    mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.job(JOB_ARN)]: { body: { job: createJob() } },
      [API.model(MODEL_ARN)]: { body: { customModel: createCustomModel() } },
    });

    // Act
    renderApp(`/bedrock/custom-models/${path}`);

    // Assert
    expect(await screen.findByText(/reads no training data, trains nothing/)).toBeInTheDocument();
  });
});
