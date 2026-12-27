import {
  BatchDeleteEvaluationJobCommand,
  BedrockClient,
  CreateEvaluationJobCommand,
  GetEvaluationJobCommand,
  ListEvaluationJobsCommand,
  ResourceNotFoundException,
  ListTagsForResourceCommand,
  StopEvaluationJobCommand,
  TagResourceCommand,
  UntagResourceCommand,
  ValidationException,
} from '@aws-sdk/client-bedrock';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestBedrockContext, withApiErrors } from '../bedrock-test-context.js';
import { createEvaluationRoutes } from './evaluation-routes.js';

const bedrockMock = mockClient(BedrockClient);
const routes = withApiErrors(createEvaluationRoutes(createTestBedrockContext()));

const ACCOUNT = '000000000000';
const JOB_ID = '00000cecjnnh';
const JOB_ARN = `arn:aws:bedrock:us-east-1:${ACCOUNT}:evaluation-job/${JOB_ID}`;
const JOB_PATH = `/evaluation-jobs/${encodeURIComponent(JOB_ARN)}`;
const ROLE_ARN = `arn:aws:iam::${ACCOUNT}:role/lc-bedrock-build-role`;
const KMS_KEY_ARN = `arn:aws:kms:us-east-1:${ACCOUNT}:key/11111111-2222-3333-4444-555555555555`;
const NOVA_PRO_ID = 'amazon.nova-pro-v1:0';
const NOVA_LITE_ID = 'amazon.nova-lite-v1:0';
const KNOWLEDGE_BASE_ID = 'ABCDEFGHIJ';
const OUTPUT_S3_URI = 's3://lc-bucket/out/';
const OWN_DATASET = {
  taskType: 'QuestionAndAnswer',
  name: 'prompts',
  s3Uri: 's3://lc-bucket/prompts.jsonl',
  metricNames: ['Builtin.Correctness'],
};
const CREATED_AT = new Date('2026-11-20T19:49:20.614Z');

const programmaticJob = {
  jobName: 'lc-eval',
  source: { type: 'model', modelIdentifier: NOVA_PRO_ID },
  datasets: [
    {
      taskType: 'QuestionAndAnswer',
      name: 'Builtin.BoolQ',
      metricNames: ['Builtin.Accuracy', 'Builtin.Robustness'],
    },
  ],
  outputS3Uri: OUTPUT_S3_URI,
  roleArn: ROLE_ARN,
};

function mockCreate(): void {
  bedrockMock.on(CreateEvaluationJobCommand).resolves({ jobArn: JOB_ARN });
  bedrockMock.on(GetEvaluationJobCommand).resolves({ jobArn: JOB_ARN });
}

function sentJob() {
  return bedrockMock.commandCalls(CreateEvaluationJobCommand)[0]?.args[0].input;
}

beforeEach(() => {
  bedrockMock.reset();
});

describe('Bedrock evaluation routes', () => {
  it('should not report a created job as refused when it can not be read afterwards', async () => {
    // Arrange: a 4xx would make the form delete the new role that the job uses
    mockCreate();
    bedrockMock.on(GetEvaluationJobCommand).rejects(
      new ResourceNotFoundException({
        message: 'No such job.',
        $metadata: { httpStatusCode: 404 },
      }),
    );

    // Act
    const response = await callRoute(routes, '/evaluation-jobs', 'POST', programmaticJob);

    // Assert
    expect(response.status).toBe(500);
    expect(response.body?.error).toMatchObject({
      message: 'The evaluation job was created, but it could not be read afterwards: No such job.',
    });
  });

  it('should list every page of model evaluations, newest first', async () => {
    // Arrange
    bedrockMock
      .on(ListEvaluationJobsCommand)
      .resolvesOnce({
        jobSummaries: [
          {
            jobArn: JOB_ARN,
            jobName: 'lc-eval',
            status: 'Completed',
            creationTime: CREATED_AT,
            jobType: 'Automated',
            evaluationTaskTypes: ['QuestionAndAnswer'],
            modelIdentifiers: [NOVA_PRO_ID],
            inferenceConfigSummary: { modelConfigSummary: { bedrockModelIdentifiers: [] } },
            applicationType: 'ModelEvaluation',
          },
        ],
        nextToken: 'page-2',
      })
      .resolvesOnce({ jobSummaries: [] });

    // Act
    const response = await callRoute(routes, '/evaluation-jobs');

    // Assert
    expect(response).toEqual({
      status: 200,
      body: {
        evaluationJobs: [
          {
            arn: JOB_ARN,
            id: JOB_ID,
            name: 'lc-eval',
            status: 'Completed',
            jobType: 'Automated',
            applicationType: 'ModelEvaluation',
            taskTypes: ['QuestionAndAnswer'],
            modelIdentifiers: [NOVA_PRO_ID],
            knowledgeBaseIds: [],
            ownResponsesNames: [],
            evaluatorModelIdentifiers: [],
            createdAt: CREATED_AT.toISOString(),
          },
        ],
      },
    });
    const calls = bedrockMock.commandCalls(ListEvaluationJobsCommand);
    expect(calls.map((call) => call.args[0].input)).toEqual([
      {
        sortBy: 'CreationTime',
        sortOrder: 'Descending',
        maxResults: 100,
        nextToken: undefined,
      },
      expect.objectContaining({ nextToken: 'page-2' }),
    ]);
  });

  it('should list the RAG evaluations with what they evaluate', async () => {
    // Arrange
    bedrockMock.on(ListEvaluationJobsCommand).resolves({
      jobSummaries: [
        {
          jobArn: JOB_ARN,
          jobName: 'lc-rag',
          status: 'Completed',
          creationTime: CREATED_AT,
          jobType: 'Automated',
          evaluationTaskTypes: ['QuestionAndAnswer'],
          inferenceConfigSummary: {
            ragConfigSummary: {
              bedrockKnowledgeBaseIdentifiers: [KNOWLEDGE_BASE_ID],
              precomputedRagSourceIdentifiers: ['my-rag'],
            },
          },
        },
      ],
    });

    // Act
    const response = await callRoute(routes, '/evaluation-jobs?applicationType=RagEvaluation');

    // Assert
    expect(response.body).toMatchObject({
      evaluationJobs: [{ knowledgeBaseIds: [KNOWLEDGE_BASE_ID], ownResponsesNames: ['my-rag'] }],
    });
  });

  it('should sort the jobs without a type by what they evaluate', async () => {
    // Arrange
    const nothing = {
      modelConfigSummary: {
        bedrockModelIdentifiers: [],
        precomputedInferenceSourceIdentifiers: [],
      },
      ragConfigSummary: {
        bedrockKnowledgeBaseIdentifiers: [],
        precomputedRagSourceIdentifiers: [],
      },
    };
    const job = (jobName: string, inferenceConfigSummary: object) => ({
      jobArn: `${JOB_ARN}-${jobName}`,
      jobName,
      status: 'Completed' as const,
      creationTime: CREATED_AT,
      jobType: 'Automated' as const,
      evaluationTaskTypes: ['QuestionAndAnswer' as const],
      inferenceConfigSummary: { ...nothing, ...inferenceConfigSummary },
    });
    bedrockMock.on(ListEvaluationJobsCommand).resolves({
      jobSummaries: [
        job('model', { modelConfigSummary: { bedrockModelIdentifiers: [NOVA_PRO_ID] } }),
        job('kb', { ragConfigSummary: { bedrockKnowledgeBaseIdentifiers: [KNOWLEDGE_BASE_ID] } }),
        job('own-rag', { ragConfigSummary: { precomputedRagSourceIdentifiers: ['my-rag'] } }),
      ],
    });
    const namesOf = async (type: string) => {
      const { body } = await callRoute(routes, `/evaluation-jobs?applicationType=${type}`);
      return (body?.['evaluationJobs'] as { name: string }[]).map(({ name }) => name);
    };

    // Act
    const names = [await namesOf('ModelEvaluation'), await namesOf('RagEvaluation')];

    // Assert
    expect(names).toEqual([['model'], ['kb', 'own-rag']]);
  });

  it('should create a programmatic evaluation of a model and answer 201', async () => {
    // Arrange
    mockCreate();

    // Act
    const response = await callRoute(routes, '/evaluation-jobs', 'POST', {
      ...programmaticJob,
      datasets: [...programmaticJob.datasets, OWN_DATASET],
      kmsKeyArn: KMS_KEY_ARN,
      tags: { team: 'lc' },
    });

    // Assert
    expect(response.status).toBe(201);
    expect(sentJob()).toEqual({
      jobName: 'lc-eval',
      roleArn: ROLE_ARN,
      customerEncryptionKeyId: KMS_KEY_ARN,
      jobTags: [{ key: 'team', value: 'lc' }],
      applicationType: 'ModelEvaluation',
      evaluationConfig: {
        automated: {
          datasetMetricConfigs: [
            {
              taskType: 'QuestionAndAnswer',
              dataset: { name: 'Builtin.BoolQ' },
              metricNames: ['Builtin.Accuracy', 'Builtin.Robustness'],
            },
            {
              taskType: 'QuestionAndAnswer',
              dataset: { name: 'prompts', datasetLocation: { s3Uri: OWN_DATASET.s3Uri } },
              metricNames: ['Builtin.Correctness'],
            },
          ],
        },
      },
      inferenceConfig: { models: [{ bedrockModel: { modelIdentifier: NOVA_PRO_ID } }] },
      outputDataConfig: { s3Uri: OUTPUT_S3_URI },
    });
  });

  it('should send the evaluator model and the custom metrics of a judge evaluation', async () => {
    // Arrange
    mockCreate();

    // Act
    await callRoute(routes, '/evaluation-jobs', 'POST', {
      ...programmaticJob,
      source: { type: 'ownModelResponses', name: 'my-model' },
      datasets: [OWN_DATASET],
      evaluatorModelIdentifier: NOVA_PRO_ID,
      customMetrics: {
        evaluatorModelIdentifier: NOVA_LITE_ID,
        metrics: [
          {
            name: 'Tone',
            instructions: 'Rate {{prediction}}',
            ratingScale: [
              { definition: 'Good', value: 1 },
              { definition: 'Bad', value: 'poor' },
            ],
          },
        ],
      },
    });

    // Assert
    expect(sentJob()).toMatchObject({
      applicationType: 'ModelEvaluation',
      evaluationConfig: {
        automated: {
          evaluatorModelConfig: { bedrockEvaluatorModels: [{ modelIdentifier: NOVA_PRO_ID }] },
          customMetricConfig: {
            customMetrics: [
              {
                customMetricDefinition: {
                  name: 'Tone',
                  instructions: 'Rate {{prediction}}',
                  ratingScale: [
                    { definition: 'Good', value: { floatValue: 1 } },
                    { definition: 'Bad', value: { stringValue: 'poor' } },
                  ],
                },
              },
            ],
            evaluatorModelConfig: { bedrockEvaluatorModels: [{ modelIdentifier: NOVA_LITE_ID }] },
          },
        },
      },
      inferenceConfig: {
        models: [{ precomputedInferenceSource: { inferenceSourceIdentifier: 'my-model' } }],
      },
    });
  });

  it.each([
    {
      name: 'the retrieval of a knowledge base',
      source: {
        type: 'knowledgeBase',
        knowledgeBaseId: KNOWLEDGE_BASE_ID,
        retrieval: {
          numberOfResults: 3,
          searchType: 'SEMANTIC',
          filter: { key: 'year', operator: 'greaterThan', value: 2020 },
        },
      },
      ragConfig: {
        knowledgeBaseConfig: {
          retrieveConfig: {
            knowledgeBaseId: KNOWLEDGE_BASE_ID,
            knowledgeBaseRetrievalConfiguration: {
              vectorSearchConfiguration: {
                numberOfResults: 3,
                overrideSearchType: 'SEMANTIC',
                filter: { greaterThan: { key: 'year', value: 2020 } },
              },
            },
          },
        },
      },
    },
    {
      name: 'the retrieval and the responses of a knowledge base',
      source: {
        type: 'knowledgeBase',
        knowledgeBaseId: KNOWLEDGE_BASE_ID,
        responseModelIdentifier: NOVA_LITE_ID,
      },
      ragConfig: {
        knowledgeBaseConfig: {
          retrieveAndGenerateConfig: {
            type: 'KNOWLEDGE_BASE',
            knowledgeBaseConfiguration: {
              knowledgeBaseId: KNOWLEDGE_BASE_ID,
              modelArn: NOVA_LITE_ID,
              retrievalConfiguration: { vectorSearchConfiguration: {} },
            },
          },
        },
      },
    },
    {
      name: 'retrieved text of your own',
      source: { type: 'ownRagResponses', name: 'my-rag', retrievalOnly: true },
      ragConfig: {
        precomputedRagSourceConfig: { retrieveSourceConfig: { ragSourceIdentifier: 'my-rag' } },
      },
    },
    {
      name: 'responses of your own',
      source: { type: 'ownRagResponses', name: 'my-rag', retrievalOnly: false },
      ragConfig: {
        precomputedRagSourceConfig: {
          retrieveAndGenerateSourceConfig: { ragSourceIdentifier: 'my-rag' },
        },
      },
    },
  ])('should create a RAG evaluation of $name', async ({ source, ragConfig }) => {
    // Arrange
    mockCreate();

    // Act
    const response = await callRoute(routes, '/evaluation-jobs', 'POST', {
      ...programmaticJob,
      source,
      datasets: [OWN_DATASET],
      evaluatorModelIdentifier: NOVA_PRO_ID,
    });

    // Assert
    expect(response.status).toBe(201);
    expect(sentJob()).toMatchObject({
      applicationType: 'RagEvaluation',
      inferenceConfig: { ragConfigs: [ragConfig] },
    });
  });

  it.each<[Record<string, unknown>, string]>([
    [{ jobName: 'LC_Eval' }, 'uppercase letters and an underscore'],
    [{ jobName: 'lc-eval-' }, 'a trailing hyphen'],
    [{ jobName: 'a'.repeat(64) }, 'a 64-character name'],
    [{ datasets: [] }, 'no dataset'],
    [{ datasets: [{ ...OWN_DATASET, taskType: 'Custom' }] }, 'the Custom task type'],
    [{ datasets: [{ ...OWN_DATASET, metricNames: [] }] }, 'no metric'],
    [{ datasets: [{ ...OWN_DATASET, s3Uri: 'https://lc/prompts.jsonl' }] }, 'no S3 URI'],
    [{ source: { type: 'ownModelResponses', name: 'two words' } }, 'a source name with a space'],
    [{ kmsKeyArn: 'alias/lc-key' }, 'a key alias instead of an ARN'],
    [{ roleArn: 'lc-role' }, 'a role name instead of an ARN'],
  ])('should refuse %j (%s)', async (changes) => {
    // Act
    const response = await callRoute(routes, '/evaluation-jobs', 'POST', {
      ...programmaticJob,
      ...changes,
    });

    // Assert
    expect(response.status).toBe(400);
    expect(bedrockMock.commandCalls(CreateEvaluationJobCommand)).toHaveLength(0);
  });

  it('should show every setting of a RAG evaluation', async () => {
    // Arrange
    const filter = { equals: { key: 'team', value: 'lc' } };
    bedrockMock.on(GetEvaluationJobCommand).resolves({
      jobArn: JOB_ARN,
      jobName: 'lc-rag',
      status: 'InProgress',
      roleArn: ROLE_ARN,
      jobType: 'Automated',
      applicationType: 'RagEvaluation',
      creationTime: CREATED_AT,
      customerEncryptionKeyId: KMS_KEY_ARN,
      evaluationConfig: {
        automated: {
          datasetMetricConfigs: [
            {
              taskType: 'QuestionAndAnswer',
              dataset: { name: 'prompts', datasetLocation: { s3Uri: OWN_DATASET.s3Uri } },
              metricNames: ['Builtin.Correctness', 'Tone'],
            },
          ],
          evaluatorModelConfig: { bedrockEvaluatorModels: [{ modelIdentifier: NOVA_PRO_ID }] },
          customMetricConfig: {
            customMetrics: [
              {
                customMetricDefinition: {
                  name: 'Tone',
                  instructions: 'Rate it',
                  ratingScale: [{ definition: 'Bad', value: { floatValue: 0 } }],
                },
              },
            ],
            evaluatorModelConfig: { bedrockEvaluatorModels: [{ modelIdentifier: NOVA_LITE_ID }] },
          },
        },
      },
      inferenceConfig: {
        ragConfigs: [
          {
            knowledgeBaseConfig: {
              retrieveConfig: {
                knowledgeBaseId: KNOWLEDGE_BASE_ID,
                knowledgeBaseRetrievalConfiguration: {
                  vectorSearchConfiguration: { numberOfResults: 3, filter },
                },
              },
            },
          },
        ],
      },
      outputDataConfig: { s3Uri: OUTPUT_S3_URI },
    });

    // Act
    const response = await callRoute(routes, JOB_PATH);

    // Assert
    expect(response.body).toEqual({
      evaluationJob: {
        arn: JOB_ARN,
        id: JOB_ID,
        name: 'lc-rag',
        description: null,
        status: 'InProgress',
        jobType: 'Automated',
        applicationType: 'RagEvaluation',
        roleArn: ROLE_ARN,
        createdAt: CREATED_AT.toISOString(),
        lastModifiedAt: null,
        failureMessages: [],
        models: [],
        knowledgeBase: {
          knowledgeBaseId: KNOWLEDGE_BASE_ID,
          responseModelIdentifier: null,
          numberOfResults: 3,
          searchType: null,
          filter,
        },
        ownResponsesName: null,
        datasetMetricConfigs: [
          {
            taskType: 'QuestionAndAnswer',
            datasetName: 'prompts',
            datasetS3Uri: OWN_DATASET.s3Uri,
            metricNames: ['Builtin.Correctness', 'Tone'],
          },
        ],
        evaluatorModelIdentifiers: [NOVA_PRO_ID],
        customMetrics: [
          {
            name: 'Tone',
            instructions: 'Rate it',
            ratingScale: [{ definition: 'Bad', value: 0 }],
          },
        ],
        customMetricsEvaluatorModelIdentifier: NOVA_LITE_ID,
        outputS3Uri: OUTPUT_S3_URI,
        kmsKeyArn: KMS_KEY_ARN,
      },
    });
  });

  it('should save only the tags that the user changed', async () => {
    // Arrange
    bedrockMock.on(ListTagsForResourceCommand).resolves({
      tags: [
        { key: 'team', value: 'lc' },
        { key: 'added-elsewhere', value: '1' },
      ],
    });
    bedrockMock.on(TagResourceCommand).resolves({});

    // Act
    const response = await callRoute(routes, `${JOB_PATH}/tags`, 'PUT', {
      tags: { team: 'new' },
      loaded: { team: 'lc' },
    });

    // Assert
    expect(response.status).toBe(204);
    expect(bedrockMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
      resourceARN: JOB_ARN,
      tags: [{ key: 'team', value: 'new' }],
    });
    expect(bedrockMock.commandCalls(UntagResourceCommand)).toHaveLength(0);
  });

  it('should read the failure messages of a failed job by its URL-encoded ARN', async () => {
    // Arrange
    bedrockMock.on(GetEvaluationJobCommand).resolves({
      jobArn: JOB_ARN,
      jobName: 'lc-eval',
      status: 'Failed',
      failureMessages: ['The provided model identifier is invalid.'],
    });

    // Act
    const response = await callRoute(routes, `/evaluation-jobs/${encodeURIComponent(JOB_ARN)}`);

    // Assert
    expect(response.body).toMatchObject({
      evaluationJob: {
        status: 'Failed',
        failureMessages: ['The provided model identifier is invalid.'],
      },
    });
  });

  it('should stop a job and pass on the 400 for one that already finished', async () => {
    // Arrange
    bedrockMock
      .on(StopEvaluationJobCommand)
      .resolvesOnce({})
      .rejectsOnce(
        new ValidationException({
          message: `Evaluation job: ${JOB_ARN} is already in a stopped state.`,
          $metadata: { httpStatusCode: 400 },
        }),
      );
    const path = `/evaluation-jobs/${encodeURIComponent(JOB_ARN)}/stop`;

    // Act
    const first = await callRoute(routes, path, 'POST');
    const second = await callRoute(routes, path, 'POST');

    // Assert
    expect(first).toEqual({ status: 204, body: null });
    expect(second.status).toBe(400);
    expect(bedrockMock.commandCalls(StopEvaluationJobCommand)[0]?.args[0].input).toEqual({
      jobIdentifier: JOB_ARN,
    });
  });

  it('should delete finished jobs and report each one the emulator refused', async () => {
    // Arrange
    const runningArn = `arn:aws:bedrock:us-east-1:${ACCOUNT}:evaluation-job/00000running`;
    bedrockMock.on(BatchDeleteEvaluationJobCommand).resolves({
      evaluationJobs: [{ jobIdentifier: JOB_ID, jobStatus: 'Deleting' }],
      errors: [{ jobIdentifier: runningArn, code: '400', message: 'The job is in progress.' }],
    });

    // Act
    const response = await callRoute(routes, '/evaluation-jobs/batch-delete', 'POST', {
      jobArns: [JOB_ARN, runningArn],
    });

    // Assert
    expect(response).toEqual({
      status: 200,
      body: {
        deleted: [{ arn: JOB_ARN, status: 'Deleting' }],
        errors: [{ arn: runningArn, code: '400', message: 'The job is in progress.' }],
      },
    });
    expect(bedrockMock.commandCalls(BatchDeleteEvaluationJobCommand)[0]?.args[0].input).toEqual({
      jobIdentifiers: [JOB_ARN, runningArn],
    });
  });

  it('should refuse a delete without jobs', async () => {
    // Act
    const response = await callRoute(routes, '/evaluation-jobs/batch-delete', 'POST', {
      jobArns: [],
    });

    // Assert
    expect(response.status).toBe(400);
  });
});
