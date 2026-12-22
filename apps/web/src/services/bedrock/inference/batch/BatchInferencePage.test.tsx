import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { API, createJob, JOB_ID, MODEL_OPTIONS } from '../inference-test-data';

const PAGE = '/bedrock/batch-inference';

describe('BatchInferencePage', () => {
  it('should show the empty state with Create job', async () => {
    // Arrange
    mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.jobs]: { body: { jobs: [] } },
    });

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByText('No batch inference models')).toBeVisible();
    expect(screen.getAllByRole('button', { name: 'Create job' })).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Stop job' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
    expect(document.title).toBe('Batch Inference | Amazon Bedrock | us-east-1');
  });

  it('should list each job with its status, model, provider and output', async () => {
    // Arrange
    mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.jobs]: { body: { jobs: [createJob()] } },
    });

    // Act
    renderApp(PAGE);

    // Assert
    const link = await screen.findByRole('link', { name: 'lc-batch-job' });
    expect(link).toHaveAttribute('href', `${PAGE}/${JOB_ID}`);
    const row = within(screen.getByRole('row', { name: /lc-batch-job/ }));
    expect(row.getByText('Completed')).toBeInTheDocument();
    expect(await row.findByText('Nova Pro')).toBeInTheDocument();
    expect(row.getByText('Amazon')).toBeInTheDocument();
    expect(row.getByText('InvokeModel')).toBeInTheDocument();
    expect(row.getByText('s3://lc-bucket/out/')).toBeInTheDocument();
    expect(
      screen.getByRole('columnheader', { name: /Creation time \(UTC[+-]\d\d:\d\d\)/ }),
    ).toBeVisible();
  });

  it('should stop only the selected jobs that still run', async () => {
    // Arrange
    const user = userEvent.setup();
    let isStopped = false;
    const running = createJob({ id: 'running00001', name: 'lc-running', status: 'InProgress' });
    const done = createJob();
    const stopPath = `${API.job('running00001')}/stop`;
    const fetchMock = mockApi({
      [API.modelOptions]: { body: MODEL_OPTIONS },
      [API.jobs]: () => ({
        body: { jobs: [isStopped ? { ...running, status: 'Stopping' } : running, done] },
      }),
      [`POST ${stopPath}`]: () => {
        isStopped = true;
        return { status: 204 };
      },
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('checkbox', { name: 'Select lc-batch-job' }));
    expect(screen.getByRole('button', { name: 'Stop job' })).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: 'Select lc-running' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Stop job' }));
    const dialog = await screen.findByRole('dialog', { name: 'Stop job lc-running?' });
    await user.click(within(dialog).getByRole('button', { name: 'Stop job' }));

    // Assert
    expect(await screen.findByText('Stopping batch inference job lc-running.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', stopPath)).toHaveLength(1);
    expect(getRequestBodies(fetchMock, 'POST', `${API.job(JOB_ID)}/stop`)).toHaveLength(0);
  });
});
