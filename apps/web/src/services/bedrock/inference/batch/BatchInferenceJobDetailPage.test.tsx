import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { API, createJob, JOB_ID, MODEL_OPTIONS } from '../inference-test-data';

const PAGE = `/bedrock/batch-inference/${JOB_ID}`;

describe('BatchInferenceJobDetailPage', () => {
  it('should show a finished job with its record counts and no Stop job', async () => {
    // Arrange
    mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.job(JOB_ID)]: { body: { job: createJob() } },
    });

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'lc-batch-job' })).toBeVisible();
    expect(screen.getByText('2 of 2 processed, 2 succeeded, 0 failed')).toBeInTheDocument();
    expect(screen.getByText('24 hours')).toBeInTheDocument();
    expect(screen.getByText('s3://lc-bucket/in/records.jsonl')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Stop job' })).toBeNull();
  });

  it('should stop a job that is in progress', async () => {
    // Arrange
    const user = userEvent.setup();
    const stopPath = `${API.job(JOB_ID)}/stop`;
    const fetchMock = mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.job(JOB_ID)]: { body: { job: createJob({ status: 'InProgress', records: null }) } },
      [`POST ${stopPath}`]: { status: 204 },
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('button', { name: 'Stop job' }));
    const dialog = await screen.findByRole('dialog', { name: 'Stop job lc-batch-job?' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Stop job' }));

    // Assert
    expect(await screen.findByText('Stopping batch inference job lc-batch-job.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', stopPath)).toHaveLength(1);
  });

  it('should show the failure message of a failed job', async () => {
    // Arrange
    const message = 'The input data at s3://lc-bucket/in/ could not be read.';
    mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.job(JOB_ID)]: { body: { job: createJob({ status: 'Failed', message, records: null }) } },
    });

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByText(message)).toBeVisible();
    expect(screen.getByText('Failed')).toBeInTheDocument();
  });
});
