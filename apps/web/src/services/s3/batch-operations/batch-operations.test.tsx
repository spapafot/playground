import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { doubleClickNext } from '../../../test/double-click';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import type { BatchJobDetail } from './batch-jobs-types';

const JOB: BatchJobDetail = {
  id: 'job-1',
  description: 'Copy logs',
  operation: 'S3PutObjectCopy',
  status: 'Suspended',
  priority: 10,
  creationTime: '2026-12-01T10:00:00.000Z',
  terminationDate: null,
  totalTasks: 4,
  succeededTasks: 0,
  failedTasks: 0,
  arn: 'arn:aws:s3:us-east-1:000000000000:job/job-1',
  roleArn: 'arn:aws:iam::000000000000:role/batch',
  isAwaitingConfirmation: true,
  failureReasons: [],
  operationSettings: [['Destination bucket', 'target']],
  manifest: { source: 'generated', bucket: 'source', filters: ['Prefix: logs/'], savedTo: null },
  report: { isEnabled: true, bucket: 'reports', prefix: 'batch', scope: 'AllTasks' },
  tags: {},
};
const LIST_PATH = '/api/s3/batch-jobs';
const DETAIL_PATH = `${LIST_PATH}/job-1`;
const ROLES_PATH = '/api/s3/batch-operations/service-roles';
const MANIFEST_PATH = '/api/s3/buckets/source/object?key=manifest.csv';

describe('Batch Operations list', () => {
  it('should offer "Run job" only for a job that waits for its confirmation', async () => {
    const user = userEvent.setup();
    mockApi({
      [LIST_PATH]: {
        body: { jobs: [JOB, { ...JOB, id: 'job-2', status: 'Complete', succeededTasks: 4 }] },
      },
    });
    renderApp('/s3/jobs');

    await user.click(await screen.findByRole('radio', { name: 'Select job-2' }));
    expect(screen.getByRole('button', { name: 'Run job' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel job' })).toBeDisabled();

    await user.click(screen.getByRole('radio', { name: 'Select job-1' }));
    expect(screen.getByRole('button', { name: 'Run job' })).toBeEnabled();
    expect(screen.getByText('100%')).toBeInTheDocument();
  });

  it('should say "Awaiting your confirmation to run" as the job page does', async () => {
    const user = userEvent.setup();
    mockApi({ [LIST_PATH]: { body: { jobs: [JOB] } } });
    renderApp('/s3/jobs');

    expect(await screen.findByText('Awaiting your confirmation to run')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Filter by status/ }));
    expect(
      screen.getByRole('option', { name: 'Awaiting your confirmation to run' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Suspended')).not.toBeInTheDocument();
  });

  it('should close a job dialog with Cancel', async () => {
    const user = userEvent.setup();
    mockApi({ [LIST_PATH]: { body: { jobs: [JOB] } } });
    renderApp('/s3/jobs');

    await user.click(await screen.findByRole('radio', { name: 'Select job-1' }));
    await user.click(screen.getByRole('button', { name: 'Run job' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('should update the priority of the selected job', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [LIST_PATH]: { body: { jobs: [JOB] } },
      [`PUT ${DETAIL_PATH}/priority`]: { status: 204 },
    });
    renderApp('/s3/jobs');

    await user.click(await screen.findByRole('radio', { name: 'Select job-1' }));
    await user.click(screen.getByRole('button', { name: 'Update priority' }));
    const dialog = await screen.findByRole('dialog');
    const input = within(dialog).getByRole('textbox', { name: 'New priority' });
    await user.clear(input);
    await user.type(input, '42');
    await user.click(within(dialog).getByRole('button', { name: 'Update priority' }));

    expect(await screen.findByText('Updated the priority of job job-1.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${DETAIL_PATH}/priority`)).toEqual([
      { priority: 42 },
    ]);
  });

  it('should send nothing when the priority was not changed', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [LIST_PATH]: { body: { jobs: [JOB] } },
      [`PUT ${DETAIL_PATH}/priority`]: { status: 204 },
    });
    renderApp('/s3/jobs');
    await user.click(await screen.findByRole('radio', { name: 'Select job-1' }));
    await user.click(screen.getByRole('button', { name: 'Update priority' }));
    const dialog = await screen.findByRole('dialog');

    await user.click(within(dialog).getByRole('button', { name: 'Update priority' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(getRequestBodies(fetchMock, 'PUT', `${DETAIL_PATH}/priority`)).toEqual([]);
  });
});

describe('Batch Operations job page', () => {
  it('should run the job after the confirmation', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [DETAIL_PATH]: { body: { job: JOB } },
      [`PUT ${DETAIL_PATH}/status`]: { status: 204 },
    });
    renderApp('/s3/jobs/job-1');

    expect(await screen.findByText('Awaiting your confirmation to run')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 's3://reports/batch/job-job-1/' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Run job' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Run job' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PUT', `${DETAIL_PATH}/status`)).toEqual([
        { status: 'Ready' },
      ]),
    );
  });

  it('should show the manifest as an S3 URI and the storage class in words', async () => {
    mockApi({
      [DETAIL_PATH]: {
        body: {
          job: {
            ...JOB,
            operationSettings: [['Storage class', 'STANDARD_IA']],
            manifest: {
              source: 'object',
              format: 'S3BatchOperations_CSV_20180820',
              fields: ['Bucket', 'Key'],
              objectArn: 'arn:aws:s3:::source/lists/manifest.csv',
              etag: 'abc',
            },
          },
        },
      },
    });

    renderApp('/s3/jobs/job-1');

    expect(
      await screen.findByRole('link', { name: 's3://source/lists/manifest.csv' }),
    ).toHaveAttribute('href', '/s3/buckets/source/object?prefix=lists%2Fmanifest.csv');
    expect(screen.getByText('Standard-IA')).toBeInTheDocument();
  });

  it('should show a dash when the job sets no storage class', async () => {
    mockApi({
      [DETAIL_PATH]: { body: { job: { ...JOB, operationSettings: [['Storage class', '']] } } },
    });

    renderApp('/s3/jobs/job-1');

    const label = await screen.findByText('Storage class');
    expect(label.closest('dt')?.nextElementSibling).toHaveTextContent(/^-$/);
  });

  it('should link the saved object list by its S3 URI', async () => {
    mockApi({
      [DETAIL_PATH]: {
        body: {
          job: {
            ...JOB,
            manifest: {
              source: 'generated',
              bucket: 'source',
              filters: [],
              savedTo: 'arn:aws:s3:::lists/job-1/manifest.json',
            },
          },
        },
      },
    });

    renderApp('/s3/jobs/job-1');

    expect(
      await screen.findByRole('link', { name: 's3://lists/job-1/manifest.json' }),
    ).toHaveAttribute('href', '/s3/buckets/lists/object?prefix=job-1%2Fmanifest.json');
  });

  it('should show why a job failed', async () => {
    mockApi({
      [DETAIL_PATH]: {
        body: {
          job: {
            ...JOB,
            status: 'Failed',
            isAwaitingConfirmation: false,
            failureReasons: [{ code: 'JobFailed', reason: 'The manifest could not be read.' }],
          },
        },
      },
    });
    renderApp('/s3/jobs/job-1');

    expect(await screen.findByText('The manifest could not be read.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run job' })).toBeDisabled();
  });
});

describe('A new job whose role S3 cannot assume', () => {
  it('should show the failure without a reload, although it waited for a confirmation', async () => {
    const reason = 'Could not assume the IAM role: arn:aws:iam::000000000000:role/batch';
    const newJob = { ...JOB, creationTime: new Date().toISOString() };
    let isPrepared = false;
    mockApi({
      [DETAIL_PATH]: () => {
        const job = isPrepared
          ? {
              ...newJob,
              status: 'Failed',
              isAwaitingConfirmation: false,
              failureReasons: [{ code: 'AccessDenied', reason }],
            }
          : newJob;
        isPrepared = true;
        return { body: { job } };
      },
    });
    renderApp('/s3/jobs/job-1');
    expect(await screen.findByText('Awaiting your confirmation to run')).toBeInTheDocument();

    expect(await screen.findByText(reason, {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run job' })).toBeDisabled();
  });
});

describe('Create job wizard', () => {
  it('should create the role first and send the object list, operation and report', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      '/api/s3/buckets': {
        body: { buckets: [{ name: 'source', creationDate: null, region: 'us-east-1' }] },
      },
      [`POST ${ROLES_PATH}`]: { status: 201, body: { role: { arn: 'arn:aws:iam::0:role/new' } } },
      [`POST ${LIST_PATH}`]: { status: 201, body: { job: JOB } },
      [DETAIL_PATH]: { body: { job: JOB } },
    });
    renderApp('/s3/jobs/create');

    await user.click(await screen.findByRole('button', { name: /Source bucket/ }));
    await user.click(await screen.findByRole('option', { name: 'source' }));
    await user.type(screen.getByRole('textbox', { name: 'Object key prefix' }), 'logs/');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.type(
      await screen.findByRole('textbox', { name: 'Copy destination' }),
      's3://target/copied/',
    );
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.type(
      await screen.findByRole('textbox', { name: 'Path to completion report destination' }),
      's3://reports',
    );
    const roleName = screen.getByRole('textbox', { name: 'Service role name' });
    await user.clear(roleName);
    await user.type(roleName, 'new');
    await user.click(screen.getByRole('button', { name: 'Add new tag' }));
    await user.type(screen.getByRole('textbox', { name: /Key/ }), 'team');
    await user.type(screen.getByRole('textbox', { name: /Value/ }), 'logs');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('team=logs')).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Create job' }));

    expect(await screen.findByText(/Successfully created job job-1/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', ROLES_PATH)).toEqual([{ roleName: 'new' }]);
    expect(getRequestBodies(fetchMock, 'POST', LIST_PATH)).toEqual([
      {
        priority: 10,
        roleArn: 'arn:aws:iam::0:role/new',
        operation: { type: 'copy', bucket: 'target', prefix: 'copied', storageClass: 'STANDARD' },
        manifest: { source: 'generated', bucket: 'source', prefix: 'logs/' },
        report: { bucket: 'reports', scope: 'FailedTasksOnly' },
        tags: { team: 'logs' },
      },
    ]);
  });

  it('should create nothing for a double click on "Next" before the review', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      '/api/s3/buckets': {
        body: { buckets: [{ name: 'source', creationDate: null, region: 'us-east-1' }] },
      },
      [`POST ${ROLES_PATH}`]: { status: 201, body: { role: { arn: 'arn:aws:iam::0:role/new' } } },
      [`POST ${LIST_PATH}`]: { status: 201, body: { job: JOB } },
    });
    renderApp('/s3/jobs/create');
    await user.click(await screen.findByRole('button', { name: /Source bucket/ }));
    await user.click(await screen.findByRole('option', { name: 'source' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.type(
      await screen.findByRole('textbox', { name: 'Copy destination' }),
      's3://target/copied/',
    );
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.type(
      await screen.findByRole('textbox', { name: 'Path to completion report destination' }),
      's3://reports',
    );

    await doubleClickNext('Create job');

    expect(await screen.findByRole('button', { name: 'Create job' })).toBeEnabled();
    expect(getRequestBodies(fetchMock, 'POST', ROLES_PATH)).toEqual([]);
    expect(getRequestBodies(fetchMock, 'POST', LIST_PATH)).toEqual([]);
  });

  it('should stay on a step with errors and name a missing manifest before it makes a role', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [MANIFEST_PATH]: { status: 404, body: errorBody('NotFound', 'Not Found') },
    });
    renderApp('/s3/jobs/create');

    await user.click(await screen.findByRole('radio', { name: /Use an existing manifest file/ }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText(/Enter the S3 URI of a CSV object/)).toBeInTheDocument();

    await user.type(
      screen.getByRole('textbox', { name: 'Manifest object' }),
      's3://source/manifest.csv',
    );
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('radio', { name: /Delete all object tags/ }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Generate completion report' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('button', { name: 'Create job' }));

    expect(
      await screen.findByText("The manifest object s3://source/manifest.csv doesn't exist."),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', ROLES_PATH)).toEqual([]);
  });

  it('should delete the new role when S3 refuses the job', async () => {
    const user = userEvent.setup();
    const deletePath = `${ROLES_PATH}/batch-role`;
    const fetchMock = mockApi({
      [MANIFEST_PATH]: { body: { object: { key: 'manifest.csv' } } },
      [`POST ${ROLES_PATH}`]: {
        status: 201,
        body: {
          role: { name: 'batch-role', arn: 'arn:aws:iam::0:role/batch-role' },
          created: true,
        },
      },
      [`POST ${LIST_PATH}`]: {
        status: 400,
        body: errorBody('InvalidRequest', 'The report bucket does not exist.'),
      },
      [`DELETE ${deletePath}`]: { status: 204 },
    });
    renderApp('/s3/jobs/create');

    await user.click(await screen.findByRole('radio', { name: /Use an existing manifest file/ }));
    await user.type(
      screen.getByRole('textbox', { name: 'Manifest object' }),
      's3://source/manifest.csv',
    );
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('radio', { name: /Delete all object tags/ }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Generate completion report' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('button', { name: 'Create job' }));

    expect(await screen.findByText('The report bucket does not exist.')).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.filter(
        ([url, init]) => String(url).endsWith(deletePath) && init?.method === 'DELETE',
      ),
    ).toHaveLength(1);
  });
});
