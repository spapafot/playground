import { GetObjectCommand, paginateListObjectsV2 } from '@aws-sdk/client-s3';
import { z } from 'zod';
import type { BedrockContext } from '../bedrock-context.js';
import { getEvaluationJob } from './evaluations-service.js';

/** <model>/taskTypes/<task type>/datasets/<dataset>/<file>; a model ARN holds slashes itself. */
const RESULT_KEY_PATTERN = /models\/(.+)\/taskTypes\/([^/]+)\/datasets\/([^/]+)\/[^/]+\.jsonl$/;
/** The averages cover every record; the page only pages through this many. */
const MAX_RECORDS = 200;

export interface RecordScoreDto {
  metricName: string;
  /** Null when no score was computed; `message` then says why. */
  score: number | null;
  message: string | null;
}

export interface EvaluationRecordDto {
  prompt: string;
  referenceResponse: string | null;
  category: string | null;
  response: string | null;
  scores: RecordScoreDto[];
  /** Why the model gave no response. */
  error: string | null;
}

export interface MetricSummaryDto {
  metricName: string;
  average: number | null;
  scoredCount: number;
  /** Why the first record without a score has none. */
  unscoredMessage: string | null;
}

export interface EvaluationResultDto {
  modelIdentifier: string;
  taskType: string;
  datasetName: string;
  recordCount: number;
  /** Only prompts with a response are scored. */
  responseCount: number;
  /** Lines of the file that are no result record. */
  unreadableCount: number;
  metrics: MetricSummaryDto[];
  records: EvaluationRecordDto[];
}

export interface EvaluationReportDto {
  results: EvaluationResultDto[];
}

const resultRecordSchema = z.object({
  inputRecord: z.object({
    prompt: z.string(),
    referenceResponse: z.string().nullish(),
    category: z.string().nullish(),
  }),
  modelResponses: z.array(z.object({ response: z.string().nullish() })).default([]),
  automatedEvaluationResult: z
    .object({ scores: z.array(z.object({ metricName: z.string(), result: z.number() })) })
    .optional(),
  unscoredMetrics: z.array(z.object({ metricName: z.string(), message: z.string() })).default([]),
  error: z.object({ errorMessage: z.string() }).optional(),
});

function toRecordDto(record: z.infer<typeof resultRecordSchema>): EvaluationRecordDto {
  const { inputRecord, modelResponses, automatedEvaluationResult, unscoredMetrics } = record;
  return {
    prompt: inputRecord.prompt,
    referenceResponse: inputRecord.referenceResponse ?? null,
    category: inputRecord.category ?? null,
    response: modelResponses[0]?.response ?? null,
    scores: [
      ...(automatedEvaluationResult?.scores ?? []).map(({ metricName, result }) => ({
        metricName,
        score: result,
        message: null,
      })),
      ...unscoredMetrics.map(({ metricName, message }) => ({ metricName, score: null, message })),
    ],
    error: record.error?.errorMessage ?? null,
  };
}

/** Null for a line that is no result record: anyone can write to the bucket. */
function parseRecord(line: string): EvaluationRecordDto | null {
  try {
    const parsed = resultRecordSchema.safeParse(JSON.parse(line));
    return parsed.success ? toRecordDto(parsed.data) : null;
  } catch {
    return null;
  }
}

function summarizeMetric(
  metricName: string,
  records: readonly EvaluationRecordDto[],
): MetricSummaryDto {
  const entries = records
    .flatMap(({ scores }) => scores)
    .filter((entry) => entry.metricName === metricName);
  const values = entries.flatMap(({ score }) => (score === null ? [] : [score]));
  return {
    metricName,
    average:
      values.length > 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : null,
    scoredCount: values.length,
    unscoredMessage: entries.find(({ message }) => message !== null)?.message ?? null,
  };
}

/** The averages and the records of one result file; null for a file with another name. */
export function toEvaluationResult(key: string, content: string): EvaluationResultDto | null {
  const match = RESULT_KEY_PATTERN.exec(key);
  if (!match) return null;
  const [, modelIdentifier = '', taskType = '', datasetName = ''] = match;
  const lines = content.split('\n').filter((line) => line.trim() !== '');
  const records = lines.flatMap((line) => parseRecord(line) ?? []);
  const metricNames = new Set(
    records.flatMap(({ scores }) => scores.map(({ metricName }) => metricName)),
  );
  return {
    modelIdentifier,
    taskType,
    datasetName,
    recordCount: records.length,
    responseCount: records.filter(({ response }) => response !== null).length,
    unreadableCount: lines.length - records.length,
    metrics: [...metricNames].map((metricName) => summarizeMetric(metricName, records)),
    records: records.slice(0, MAX_RECORDS),
  };
}

/** The bucket and the folder of a job's results. Bedrock drops the slashes around the prefix. */
function resultsLocation(outputS3Uri: string, jobName: string, jobId: string) {
  const [bucket = '', ...folders] = outputS3Uri.replace(/^s3:\/\//, '').split('/');
  const prefix = folders.join('/').replace(/^\/+|\/+$/g, '');
  return { bucket, prefix: `${prefix ? `${prefix}/` : ''}${jobName}/${jobId}/` };
}

/** Empty when the job wrote no results. A bucket that is gone is a 404. */
export async function getEvaluationReport(
  context: BedrockContext,
  arn: string,
): Promise<EvaluationReportDto> {
  const job = await getEvaluationJob(context, arn);
  if (!job.outputS3Uri) return { results: [] };
  const { bucket, prefix } = resultsLocation(job.outputS3Uri, job.name, job.id);
  const client = context.s3();
  const results: EvaluationResultDto[] = [];
  for await (const page of paginateListObjectsV2({ client }, { Bucket: bucket, Prefix: prefix })) {
    for (const { Key: key = '' } of page.Contents ?? []) {
      if (!RESULT_KEY_PATTERN.test(key)) continue;
      const object = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
      const result = toEvaluationResult(key, (await object.Body?.transformToString()) ?? '');
      if (result) results.push(result);
    }
  }
  return { results };
}
