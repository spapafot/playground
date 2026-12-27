import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import {
  createLiveBucket,
  expectLive,
  putLiveObject,
  removeLiveBucket,
  waitFor,
} from '../shared/live-test-helpers.js';
import type { BatchJobDetail, BatchJobSummary } from './batch-jobs-types.js';

const MISSING_ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-s3a-batch-missing';
const FINAL_STATUSES = ['Complete', 'Failed', 'Cancelled'];

let source = '';
let target = '';
let roleName = '';
let roleArn = '';

async function createJob(input: object): Promise<BatchJobDetail> {
  const { job } = await expectLive<{ job: BatchJobDetail }>(201, '/batch-jobs', 'POST', {
    priority: 10,
    roleArn,
    ...input,
  });
  return job;
}

async function getJob(id: string): Promise<BatchJobDetail> {
  return (await expectLive<{ job: BatchJobDetail }>(200, `/batch-jobs/${id}`)).job;
}

async function runJob(id: string): Promise<BatchJobDetail> {
  await waitFor(
    () => getJob(id),
    (job) => job.isAwaitingConfirmation,
  );
  await expectLive(204, `/batch-jobs/${id}/status`, 'PUT', { status: 'Ready' });
  return waitFor(
    () => getJob(id),
    (job) => FINAL_STATUSES.includes(job.status),
  );
}

async function listKeys(bucket: string, prefix: string): Promise<string[]> {
  const { objects } = await expectLive<{ objects: { key: string }[] }>(
    200,
    `/buckets/${bucket}/objects?prefix=${encodeURIComponent(prefix)}`,
  );
  return objects.map((object) => object.key);
}

describeLive('S3 Batch Operations against the emulator', () => {
  beforeAll(async () => {
    source = await createLiveBucket('batch-src');
    target = await createLiveBucket('batch-dst');
    roleName = uniqueName('lc-s3a-batch');
    const { role } = await expectLive<{ role: { arn: string } }>(
      201,
      '/batch-operations/service-roles',
      'POST',
      { roleName },
    );
    roleArn = role.arn;
    for (const key of ['logs/1.txt', 'logs/2.txt', 'other.txt']) {
      await putLiveObject(source, key, key);
    }
  });

  afterAll(async () => {
    await removeLiveBucket(source);
    await removeLiveBucket(target);
    await expectLive(204, `/batch-operations/service-roles/${roleName}`, 'DELETE');
  });

  it('should copy the objects of a generated list after the confirmation', async () => {
    const created = await createJob({
      description: 'Copy logs',
      operation: { type: 'copy', bucket: target, prefix: 'copied' },
      manifest: { source: 'generated', bucket: source, prefix: 'logs/' },
      tags: { team: 's3' },
    });

    const finished = await runJob(created.id);

    expect(finished).toMatchObject({
      status: 'Complete',
      operation: 'S3PutObjectCopy',
      totalTasks: 2,
      succeededTasks: 2,
      failedTasks: 0,
      tags: { team: 's3' },
    });
    expect(await listKeys(target, 'copied/logs/')).toEqual([
      'copied/logs/1.txt',
      'copied/logs/2.txt',
    ]);
  });

  it('should count a missing object of a CSV manifest as failed and write a report', async () => {
    await putLiveObject(source, 'manifest.csv', `${source},other.txt\n${source},missing.txt\n`);
    const created = await createJob({
      operation: { type: 'replaceTags', tags: { stage: 'dev' } },
      manifest: { source: 'csv', bucket: source, key: 'manifest.csv', hasVersionIds: false },
      report: { bucket: target, prefix: 'reports', scope: 'AllTasks' },
    });

    const finished = await runJob(created.id);

    expect(finished).toMatchObject({ status: 'Complete', succeededTasks: 1, failedTasks: 1 });
    const { object } = await expectLive<{ object: { tags: object } }>(
      200,
      `/buckets/${source}/object?key=other.txt`,
    );
    expect(object.tags).toEqual({ stage: 'dev' });
    expect(await listKeys(target, `reports/job-${created.id}/`)).toContain(
      `reports/job-${created.id}/manifest.json`,
    );
  });

  it('should fail a job before its confirmation when S3 cannot assume its role', async () => {
    const created = await createJob({
      roleArn: MISSING_ROLE_ARN,
      operation: { type: 'deleteTags' },
      manifest: { source: 'generated', bucket: source, prefix: 'logs/' },
    });

    const failed = await waitFor(
      () => getJob(created.id),
      (job) => FINAL_STATUSES.includes(job.status),
    );

    expect(created.isAwaitingConfirmation).toBe(true);
    expect(failed).toMatchObject({
      status: 'Failed',
      isAwaitingConfirmation: false,
      failedTasks: 0,
      failureReasons: [{ code: 'AccessDenied', reason: expect.stringContaining(MISSING_ROLE_ARN) }],
    });
  });

  it('should delete a role that it made, and keep one that it did not', async () => {
    const newRoleName = uniqueName('lc-s3a-batch-role');
    const otherRoleName = uniqueName('lc-s3a-files-role');
    await expectLive(201, '/batch-operations/service-roles', 'POST', { roleName: newRoleName });
    await expectLive(201, '/files/service-roles', 'POST', { roleName: otherRoleName });

    await expectLive(204, `/batch-operations/service-roles/${newRoleName}`, 'DELETE');
    await expectLive(400, `/batch-operations/service-roles/${otherRoleName}`, 'DELETE');
    await expectLive(204, `/files/service-roles/${otherRoleName}`, 'DELETE');

    const { roles } = await expectLive<{ roles: { name: string }[] }>(
      200,
      '/batch-operations/service-roles',
    );
    expect(roles.map(({ name }) => name)).not.toContain(newRoleName);
    expect(roles.map(({ name }) => name)).not.toContain(otherRoleName);
  });

  it('should change the priority, cancel the job and refuse to run it afterwards', async () => {
    const { id } = await createJob({
      operation: { type: 'deleteTags' },
      manifest: { source: 'generated', bucket: source },
    });

    await expectLive(204, `/batch-jobs/${id}/priority`, 'PUT', { priority: 99 });
    await expectLive(204, `/batch-jobs/${id}/status`, 'PUT', { status: 'Cancelled' });
    const cancelled = await waitFor(
      () => getJob(id),
      (job) => job.status === 'Cancelled',
    );
    const { jobs } = await expectLive<{ jobs: BatchJobSummary[] }>(200, '/batch-jobs');

    expect(cancelled).toMatchObject({ status: 'Cancelled', priority: 99 });
    expect(jobs).toContainEqual(expect.objectContaining({ id, status: 'Cancelled' }));
    await expectLive(400, `/batch-jobs/${id}/status`, 'PUT', { status: 'Ready' });
  });

  it('should answer 404 for a missing manifest object and for an unknown job', async () => {
    const missing = await expectLive<{ error: { message: string } }>(404, '/batch-jobs', 'POST', {
      priority: 1,
      roleArn,
      operation: { type: 'deleteTags' },
      manifest: { source: 'csv', bucket: source, key: 'gone.csv', hasVersionIds: false },
    });
    await expectLive(404, '/batch-jobs/00000000-0000-0000-0000-000000000000');

    expect(missing.error.message).toBe(
      `The manifest object s3://${source}/gone.csv doesn't exist.`,
    );
  });
});
