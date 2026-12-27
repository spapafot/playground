import { BedrockClient, GetEvaluationJobCommand } from '@aws-sdk/client-bedrock';
import {
  GetObjectCommand,
  type GetObjectCommandOutput,
  ListObjectsV2Command,
  NoSuchBucket,
  S3Client,
} from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestBedrockContext, withApiErrors } from '../bedrock-test-context.js';
import { toEvaluationResult } from './evaluation-report.js';
import { createEvaluationRoutes } from './evaluation-routes.js';

const bedrockMock = mockClient(BedrockClient);
const s3Mock = mockClient(S3Client);
const routes = withApiErrors(createEvaluationRoutes(createTestBedrockContext()));

const JOB_ID = '00000cecjnnh';
const JOB_ARN = `arn:aws:bedrock:us-east-1:000000000000:evaluation-job/${JOB_ID}`;
const REPORT_PATH = `/evaluation-jobs/${encodeURIComponent(JOB_ARN)}/report`;
const NOVA_PRO_ID = 'amazon.nova-pro-v1:0';
const RESULTS_FOLDER = `out/lc-eval/${JOB_ID}/`;
const RESULT_KEY = `${RESULTS_FOLDER}models/${NOVA_PRO_ID}/taskTypes/QuestionAndAnswer/datasets/prompts/output.jsonl`;

function resultLine(prompt: string, accuracy: number): string {
  return JSON.stringify({
    inputRecord: { prompt, referenceResponse: 'yes', category: 'facts' },
    modelResponses: [{ response: 'An answer', modelIdentifier: NOVA_PRO_ID }],
    automatedEvaluationResult: {
      scores: [{ metricName: 'Builtin.Accuracy', result: accuracy }],
    },
    unscoredMetrics: [{ metricName: 'Builtin.Robustness', message: 'Not computed here.' }],
  });
}

function mockJob(outputS3Uri: string): void {
  bedrockMock.on(GetEvaluationJobCommand).resolves({
    jobArn: JOB_ARN,
    jobName: 'lc-eval',
    outputDataConfig: { s3Uri: outputS3Uri },
  });
}

/** The SDK hands out a stream with a transformToString helper. */
function textBody(text: string) {
  return { transformToString: () => Promise.resolve(text) } as GetObjectCommandOutput['Body'];
}

beforeEach(() => {
  bedrockMock.reset();
  s3Mock.reset();
});

describe('toEvaluationResult', () => {
  it('should average each metric over the records that have a score', () => {
    // Act
    const result = toEvaluationResult(RESULT_KEY, `${resultLine('a', 1)}\n${resultLine('b', 0)}\n`);

    // Assert
    expect(result).toMatchObject({
      modelIdentifier: NOVA_PRO_ID,
      taskType: 'QuestionAndAnswer',
      datasetName: 'prompts',
      recordCount: 2,
      responseCount: 2,
      unreadableCount: 0,
      metrics: [
        { metricName: 'Builtin.Accuracy', average: 0.5, scoredCount: 2, unscoredMessage: null },
        {
          metricName: 'Builtin.Robustness',
          average: null,
          scoredCount: 0,
          unscoredMessage: 'Not computed here.',
        },
      ],
    });
    expect(result?.records[1]).toEqual({
      prompt: 'b',
      referenceResponse: 'yes',
      category: 'facts',
      response: 'An answer',
      scores: [
        { metricName: 'Builtin.Accuracy', score: 0, message: null },
        { metricName: 'Builtin.Robustness', score: null, message: 'Not computed here.' },
      ],
      error: null,
    });
  });

  it('should keep the error of a record that the model did not answer', () => {
    const line = JSON.stringify({
      inputRecord: { prompt: 'a' },
      modelResponses: [{ modelIdentifier: NOVA_PRO_ID }],
      error: { errorMessage: 'The model does not run.' },
    });

    const result = toEvaluationResult(RESULT_KEY, line);

    expect(result).toMatchObject({ recordCount: 1, responseCount: 0 });
    expect(result?.records).toEqual([
      {
        prompt: 'a',
        referenceResponse: null,
        category: null,
        response: null,
        scores: [],
        error: 'The model does not run.',
      },
    ]);
  });

  it('should count the lines that are no result record', () => {
    const content = ['not json', '{"other":true}', resultLine('a', 1)].join('\n');

    expect(toEvaluationResult(RESULT_KEY, content)).toMatchObject({
      recordCount: 1,
      unreadableCount: 2,
    });
  });

  it('should average every record but return only the first 200', () => {
    const lines = Array.from({ length: 300 }, (_, index) => resultLine('a', index < 150 ? 1 : 0));

    const result = toEvaluationResult(RESULT_KEY, lines.join('\n'));

    expect(result?.recordCount).toBe(300);
    expect(result?.metrics[0]?.average).toBe(0.5);
    expect(result?.records).toHaveLength(200);
  });

  it('should read the model from a key that holds its ARN', () => {
    const profileArn = 'arn:aws:bedrock:us-east-1:000000000000:inference-profile/us.nova';
    const key = `x/1/models/${profileArn}/taskTypes/Generation/datasets/d/output.jsonl`;

    expect(toEvaluationResult(key, '')?.modelIdentifier).toBe(profileArn);
  });
});

describe('GET /evaluation-jobs/:arn/report', () => {
  it.each(['s3://lc-bucket/out/', 's3://lc-bucket/out'])(
    'should read the result files of the job under %s',
    async (outputS3Uri) => {
      // Arrange
      mockJob(outputS3Uri);
      s3Mock
        .on(ListObjectsV2Command)
        .resolves({ Contents: [{ Key: RESULT_KEY }, { Key: `${RESULTS_FOLDER}manifest.json` }] });
      s3Mock.on(GetObjectCommand).resolves({ Body: textBody(resultLine('a', 1)) });

      // Act
      const { status, body } = await callRoute(routes, REPORT_PATH);

      // Assert
      expect(status).toBe(200);
      expect(body).toMatchObject({ report: { results: [{ datasetName: 'prompts' }] } });
      expect(s3Mock.commandCalls(ListObjectsV2Command)[0]?.args[0].input).toMatchObject({
        Bucket: 'lc-bucket',
        Prefix: RESULTS_FOLDER,
      });
      expect(s3Mock.commandCalls(GetObjectCommand).map(({ args }) => args[0].input.Key)).toEqual([
        RESULT_KEY,
      ]);
    },
  );

  it('should answer without results when the job wrote no file', async () => {
    mockJob('s3://lc-bucket');
    s3Mock.on(ListObjectsV2Command).resolves({});

    const { body } = await callRoute(routes, REPORT_PATH);

    expect(body).toEqual({ report: { results: [] } });
    expect(s3Mock.commandCalls(ListObjectsV2Command)[0]?.args[0].input.Prefix).toBe(
      `lc-eval/${JOB_ID}/`,
    );
  });

  it('should answer 404 when the bucket of the results is gone', async () => {
    mockJob('s3://lc-bucket/out/');
    s3Mock.on(ListObjectsV2Command).rejects(
      new NoSuchBucket({
        message: 'The bucket does not exist',
        $metadata: { httpStatusCode: 404 },
      }),
    );

    expect((await callRoute(routes, REPORT_PATH)).status).toBe(404);
  });
});
