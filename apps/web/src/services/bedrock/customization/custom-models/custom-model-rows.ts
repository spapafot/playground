import { isJobRunning } from '../customization-format';
import type {
  CustomizationJobSummary,
  CustomModelSummary,
  ModelCopyJob,
} from '../customization-types';

/** A model with the job that made it, as the console's one table lists them. */
export interface CustomModelRow {
  /** The ARN of the job, or of a model without one. */
  id: string;
  modelName: string;
  /** Null before the job has made the model, and after the model was deleted. */
  model: CustomModelSummary | null;
  job: CustomizationJobSummary | null;
  copyJob: ModelCopyJob | null;
  baseModelId: string | null;
  creationTime: string | null;
}

export function isRowRunning({ model, job, copyJob }: CustomModelRow): boolean {
  return (
    model?.status === 'Creating' ||
    isJobRunning(job?.status ?? null) ||
    copyJob?.status === 'InProgress'
  );
}

/**
 * One row per job, because Bedrock keeps the job of a deleted model, and one per model that no job
 * names.
 */
export function toCustomModelRows(
  models: readonly CustomModelSummary[],
  jobs: readonly CustomizationJobSummary[],
  copyJobs: readonly ModelCopyJob[],
): CustomModelRow[] {
  const modelsByArn = new Map(models.map((model) => [model.arn, model]));
  // A job names its model before the model exists
  const takeModel = (arn: string | null): CustomModelSummary | null => {
    const model = arn ? modelsByArn.get(arn) : undefined;
    if (model) modelsByArn.delete(model.arn);
    return model ?? null;
  };
  const jobRows = jobs.map((job): CustomModelRow => {
    const model = takeModel(job.customModelArn);
    return {
      id: job.arn,
      modelName: model?.name ?? job.customModelName ?? '',
      model,
      job,
      copyJob: null,
      baseModelId: job.baseModelId,
      creationTime: job.creationTime,
    };
  });
  const copyRows = copyJobs.map((copyJob): CustomModelRow => {
    const model = takeModel(copyJob.targetModelArn);
    return {
      id: copyJob.arn,
      modelName: model?.name ?? copyJob.targetModelName ?? '',
      model,
      job: null,
      copyJob,
      baseModelId: model?.baseModelId ?? null,
      creationTime: copyJob.creationTime,
    };
  });
  const otherRows = [...modelsByArn.values()].map((model): CustomModelRow => ({
    id: model.arn,
    modelName: model.name,
    model,
    job: null,
    copyJob: null,
    baseModelId: model.baseModelId,
    creationTime: model.creationTime,
  }));
  return [...jobRows, ...copyRows, ...otherRows];
}
