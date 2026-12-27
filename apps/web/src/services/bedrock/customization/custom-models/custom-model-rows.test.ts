import { describe, expect, it } from 'vitest';

import {
  createCopyJob,
  createCustomModel,
  createJob,
  JOB_ARN,
  MODEL_ARN,
} from '../customization-test-data';
import { isRowRunning, toCustomModelRows } from './custom-model-rows';

describe('toCustomModelRows', () => {
  it('should show a model and the job that made it in one row', () => {
    const rows = toCustomModelRows([createCustomModel()], [createJob()], []);

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: JOB_ARN,
      modelName: 'lc-model',
      model: { arn: MODEL_ARN },
      job: { name: 'lc-job' },
    });
  });

  it('should keep the job of a deleted model, without a model', () => {
    const [row] = toCustomModelRows([], [createJob()], []);

    expect(row).toMatchObject({ modelName: 'lc-model', model: null, job: { arn: JOB_ARN } });
  });

  it('should show a copy with its copy job', () => {
    const copyJob = createCopyJob();
    const copy = createCustomModel({
      arn: copyJob.targetModelArn ?? '',
      name: 'lc-copy',
      copiedFromArn: MODEL_ARN,
    });

    const rows = toCustomModelRows([createCustomModel(), copy], [createJob()], [copyJob]);

    expect(rows.map(({ modelName, model }) => [modelName, model?.arn])).toEqual([
      ['lc-model', MODEL_ARN],
      ['lc-copy', copy.arn],
    ]);
    expect(rows[1]).toMatchObject({ job: null, copyJob });
  });

  it('should add a model that no job names', () => {
    const rows = toCustomModelRows([createCustomModel()], [], []);

    expect(rows).toMatchObject([{ id: MODEL_ARN, job: null, copyJob: null }]);
  });
});

describe('isRowRunning', () => {
  it.each([
    [createJob({ status: 'InProgress' }), null, true],
    [createJob({ status: 'Stopping' }), null, true],
    [createJob(), null, false],
    [null, createCopyJob({ status: 'InProgress' }), true],
    [null, createCopyJob({ status: 'Failed' }), false],
  ])('should tell a running job from a finished one', (job, copyJob, expected) => {
    const [row] = toCustomModelRows([], job ? [job] : [], copyJob ? [copyJob] : []);

    expect(row && isRowRunning(row)).toBe(expected);
  });
});
