import {
  CreateEvaluationJobCommand,
  type EvaluationInferenceConfig,
} from '@aws-sdk/client-bedrock';
import {
  CreateBlueprintCommand,
  CreateDataAutomationProjectCommand,
  GetBlueprintCommand,
  GetDataAutomationProjectCommand,
} from '@aws-sdk/client-bedrock-data-automation';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import {
  createLiveBedrockContext,
  createLiveKmsKey,
  deleteLiveKmsKey,
} from '../bedrock-live-context.js';
import type {
  BlueprintDto,
  BlueprintSummaryDto,
  BlueprintVersionDto,
} from './blueprints-service.js';
import type { EvaluationReportDto } from './evaluation-report.js';
import type {
  DeleteEvaluationJobsResultDto,
  EvaluationJobDto,
  EvaluationJobSummaryDto,
} from './evaluations-service.js';
import type { ProjectDto, ProjectSummaryDto } from './projects-service.js';
import type { StandardOutputSettings } from './standard-output.js';

const HTTP_OK = 200;
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const NOVA_PRO_ID = 'amazon.nova-pro-v1:0';
const POLL_INTERVAL_MS = 1000;
const WAIT_TIMEOUT_MS = 60_000;
const FINAL_JOB_STATUSES = new Set(['Completed', 'Failed', 'Stopped']);
const DATASET_KEY = 'datasets/prompts.jsonl';
const DATASET_RECORDS = [
  { prompt: 'Is the sky blue?', referenceResponse: 'yes', category: 'colours' },
  { prompt: 'Is grass red?', referenceResponse: 'no', category: 'colours' },
]
  .map((record) => JSON.stringify(record))
  .join('\n');
const SCHEMA = JSON.stringify({
  $schema: 'http://json-schema.org/draft-07/schema#',
  description: 'An invoice',
  class: 'Invoice',
  type: 'object',
  definitions: {},
  properties: {
    total: { type: 'number', inferenceType: 'explicit', instruction: 'The invoice total' },
  },
});
const STANDARD_OUTPUT: StandardOutputSettings = {
  document: {
    granularity: ['DOCUMENT', 'PAGE'],
    boundingBox: true,
    generativeSummary: true,
    textFormats: ['PLAIN_TEXT', 'MARKDOWN'],
    additionalFileFormat: false,
  },
  image: {
    extractionCategories: ['CONTENT_MODERATION', 'TEXT_DETECTION'],
    boundingBox: false,
    generativeFields: ['IMAGE_SUMMARY', 'IAB'],
  },
  video: { extractionCategories: [], boundingBox: false, generativeFields: ['CHAPTER_SUMMARY'] },
  audio: {
    extractionCategories: ['TRANSCRIPT'],
    speakerLabeling: true,
    channelLabeling: false,
    generativeFields: ['AUDIO_SUMMARY'],
  },
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describeLive('Bedrock build-assess (live)', () => {
  const app = liveApp();
  const bucketName = uniqueName('lc-bedrock-build');
  const roleName = uniqueName('lc-bedrock-build-role');
  const createdBlueprintArns: string[] = [];
  const createdProjectArns: string[] = [];
  const createdJobArns: string[] = [];
  const createdKeyIds: string[] = [];
  const { dataAutomation } = createLiveBedrockContext();
  let roleArn = '';

  async function send(path: string, method = 'GET', body?: unknown) {
    const response = await app.request(`/api/bedrock${path}`, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: text ? (JSON.parse(text) as unknown) : null };
  }

  function projectPath(arn: string): string {
    return `/data-automation/projects/${encodeURIComponent(arn)}`;
  }

  function blueprintPath(arn: string): string {
    return `/data-automation/blueprints/${encodeURIComponent(arn)}`;
  }

  function jobPath(arn: string): string {
    return `/evaluation-jobs/${encodeURIComponent(arn)}`;
  }

  async function createBlueprint(prefix: string, type = 'DOCUMENT'): Promise<BlueprintDto> {
    const created = await send('/data-automation/blueprints', 'POST', {
      name: uniqueName(prefix),
      type,
      schema: SCHEMA,
    });
    expect(created.status, JSON.stringify(created.body)).toBe(HTTP_CREATED);
    const { blueprint } = created.body as { blueprint: BlueprintDto };
    createdBlueprintArns.push(blueprint.arn);
    return blueprint;
  }

  async function waitForProject(arn: string): Promise<ProjectDto> {
    const deadline = Date.now() + WAIT_TIMEOUT_MS;
    for (;;) {
      const response = await send(projectPath(arn));
      expect(response.status).toBe(HTTP_OK);
      const { project } = response.body as { project: ProjectDto };
      if (project.status !== 'IN_PROGRESS' || Date.now() > deadline) return project;
      await sleep(POLL_INTERVAL_MS);
    }
  }

  async function waitForJob(arn: string, done: (status: string) => boolean) {
    const deadline = Date.now() + WAIT_TIMEOUT_MS;
    for (;;) {
      const response = await send(jobPath(arn));
      expect(response.status).toBe(HTTP_OK);
      const { evaluationJob } = response.body as { evaluationJob: EvaluationJobDto };
      if (done(evaluationJob.status ?? '') || Date.now() > deadline) return evaluationJob;
      await sleep(POLL_INTERVAL_MS);
    }
  }

  async function createJob(prefix: string, settings: Record<string, unknown> = {}) {
    const created = await send('/evaluation-jobs', 'POST', {
      jobName: uniqueName(prefix),
      description: 'Playground live test',
      source: { type: 'model', modelIdentifier: NOVA_PRO_ID },
      datasets: [
        {
          taskType: 'QuestionAndAnswer',
          name: 'Builtin.BoolQ',
          metricNames: ['Builtin.Accuracy', 'Builtin.Robustness'],
        },
      ],
      outputS3Uri: `s3://${bucketName}/results/`,
      roleArn,
      ...settings,
    });
    expect(created.status, JSON.stringify(created.body)).toBe(HTTP_CREATED);
    const { evaluationJob } = created.body as { evaluationJob: EvaluationJobDto };
    createdJobArns.push(evaluationJob.arn);
    return evaluationJob;
  }

  beforeAll(async () => {
    const bucket = await app.request('/api/s3/buckets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: bucketName }),
    });
    expect(bucket.status).toBe(HTTP_CREATED);
    const upload = await app.request(
      `/api/s3/buckets/${bucketName}/object?key=${encodeURIComponent(DATASET_KEY)}`,
      { method: 'PUT', headers: { 'Content-Type': 'application/jsonl' }, body: DATASET_RECORDS },
    );
    expect(upload.status).toBe(HTTP_CREATED);
    const role = await send('/service-roles', 'POST', { roleName });
    expect(role.status, JSON.stringify(role.body)).toBe(HTTP_CREATED);
    roleArn = (role.body as { role: { arn: string } }).role.arn;
  });

  afterAll(async () => {
    for (const arn of createdProjectArns) await send(projectPath(arn), 'DELETE');
    for (const arn of createdBlueprintArns) await send(blueprintPath(arn), 'DELETE');
    for (const arn of createdJobArns) await send(`${jobPath(arn)}/stop`, 'POST');
    if (createdJobArns.length > 0) {
      for (const arn of createdJobArns)
        await waitForJob(arn, (status) => FINAL_JOB_STATUSES.has(status));
      await send('/evaluation-jobs/batch-delete', 'POST', { jobArns: createdJobArns });
    }
    for (const keyId of createdKeyIds) await deleteLiveKmsKey(app, keyId);
    await app.request(`/api/s3/buckets/${bucketName}/empty`, { method: 'POST' });
    await app.request(`/api/s3/buckets/${bucketName}`, { method: 'DELETE' });
    await app.request(`/api/iam/roles/${roleName}`, { method: 'DELETE' });
  });

  it('should create, version, edit and delete a blueprint', async () => {
    // Arrange
    const blueprint = await createBlueprint('lc-bedrock-build-bp');

    // Act
    const listed = await send('/data-automation/blueprints');
    const firstVersion = await send(`${blueprintPath(blueprint.arn)}/versions`, 'POST', {
      stage: 'LIVE',
    });
    const updated = await send(blueprintPath(blueprint.arn), 'PUT', {
      stage: 'LIVE',
      schema: SCHEMA.replace('An invoice', 'A receipt'),
    });
    const secondVersion = await send(`${blueprintPath(blueprint.arn)}/versions`, 'POST', {
      stage: 'LIVE',
    });
    const deletedVersion = await send(`${blueprintPath(blueprint.arn)}/versions/1`, 'DELETE');
    const versions = await send(`${blueprintPath(blueprint.arn)}/versions`);

    // Assert
    expect(blueprint).toMatchObject({
      type: 'DOCUMENT',
      className: 'Invoice',
      latestVersion: null,
    });
    const summaries = (listed.body as { blueprints: BlueprintSummaryDto[] }).blueprints;
    expect(summaries.find((summary) => summary.arn === blueprint.arn)).toMatchObject({
      name: blueprint.name,
      description: 'An invoice',
      className: 'Invoice',
    });
    expect(firstVersion.status).toBe(HTTP_CREATED);
    expect((firstVersion.body as { version: BlueprintVersionDto }).version.version).toBe('1');
    expect((updated.body as { blueprint: BlueprintDto }).blueprint).toMatchObject({
      description: 'A receipt',
      latestVersion: '1',
    });
    expect((secondVersion.body as { version: BlueprintVersionDto }).version.version).toBe('2');
    expect(deletedVersion.status).toBe(HTTP_NO_CONTENT);
    const remaining = (versions.body as { versions: BlueprintVersionDto[] }).versions;
    expect(remaining.map((version) => [version.version, version.description])).toEqual([
      ['2', 'A receipt'],
    ]);
    const duplicate = await send('/data-automation/blueprints', 'POST', {
      name: blueprint.name,
      type: 'IMAGE',
      schema: SCHEMA,
    });
    expect(duplicate.status).toBe(HTTP_CONFLICT);
    expect((await send(blueprintPath(blueprint.arn), 'DELETE')).status).toBe(HTTP_NO_CONTENT);
    createdBlueprintArns.splice(createdBlueprintArns.indexOf(blueprint.arn), 1);
    expect((await send(blueprintPath(blueprint.arn))).status).toBe(HTTP_NOT_FOUND);
  });

  it('should copy a stage, keep the two apart and refuse to replace a newer schema', async () => {
    // Arrange
    const blueprint = await createBlueprint('lc-bedrock-build-stage');
    const path = blueprintPath(blueprint.arn);
    const draftSchema = SCHEMA.replace('An invoice', 'A draft');
    const live = { schema: SCHEMA, kmsKeyId: null };
    const stagesOf = (response: { body: unknown }) =>
      (response.body as { blueprint: BlueprintDto }).blueprint.stages.map((stage) => [
        stage.stage,
        stage.description,
      ]);

    // Act
    const copied = await send(`${path}/stage-copies`, 'POST', {
      sourceStage: 'LIVE',
      targetStage: 'DEVELOPMENT',
      loaded: { source: live, target: null },
    });
    const edited = await send(path, 'PUT', {
      stage: 'DEVELOPMENT',
      schema: draftSchema,
      loaded: SCHEMA,
    });
    const versionOfLive = await send(`${path}/versions`, 'POST', { stage: 'LIVE' });
    const stale = await send(`${path}/stage-copies`, 'POST', {
      sourceStage: 'LIVE',
      targetStage: 'DEVELOPMENT',
      loaded: { source: live, target: live },
    });
    const published = await send(`${path}/stage-copies`, 'POST', {
      sourceStage: 'DEVELOPMENT',
      targetStage: 'LIVE',
      loaded: { source: { ...live, schema: draftSchema }, target: live },
    });

    // Assert
    expect(blueprint.stages.map((stage) => stage.stage)).toEqual(['LIVE']);
    expect(copied.status, JSON.stringify(copied.body)).toBe(HTTP_OK);
    expect(stagesOf(edited)).toEqual([
      ['LIVE', 'An invoice'],
      ['DEVELOPMENT', 'A draft'],
    ]);
    expect(versionOfLive.status).toBe(HTTP_CONFLICT);
    expect(stale.status).toBe(HTTP_CONFLICT);
    expect(stagesOf(published)).toEqual([
      ['LIVE', 'A draft'],
      ['DEVELOPMENT', 'A draft'],
    ]);
  });

  it('should change the tags of a blueprint', async () => {
    // Arrange
    const blueprint = await createBlueprint('lc-bedrock-build-tags');
    const path = `${blueprintPath(blueprint.arn)}/tags`;

    // Act
    const saved = await send(path, 'PUT', { tags: { team: 'lc', stage: 'test' } });
    const changed = await send(path, 'PUT', {
      tags: { team: 'core' },
      loaded: { team: 'lc', stage: 'test' },
    });

    // Assert
    expect(saved.status).toBe(HTTP_NO_CONTENT);
    expect(changed.status).toBe(HTTP_NO_CONTENT);
    expect((await send(path)).body).toEqual({ tags: { team: 'core' } });
  });

  it('should keep the KMS key of a blueprint and refuse an edit of an older schema', async () => {
    // Arrange
    const keyId = await createLiveKmsKey(app, uniqueName('lc-bedrock-build'));
    createdKeyIds.push(keyId);
    const { blueprint } = await dataAutomation().send(
      new CreateBlueprintCommand({
        blueprintName: uniqueName('lc-bedrock-build-kms'),
        type: 'DOCUMENT',
        schema: SCHEMA,
        encryptionConfiguration: { kmsKeyId: keyId, kmsEncryptionContext: { team: 'lc' } },
      }),
    );
    const blueprintArn = blueprint?.blueprintArn ?? '';
    createdBlueprintArns.push(blueprintArn);
    const read = async () =>
      (await dataAutomation().send(new GetBlueprintCommand({ blueprintArn }))).blueprint;
    const before = await read();

    // Act
    const saved = await send(blueprintPath(blueprintArn), 'PUT', {
      stage: 'LIVE',
      schema: SCHEMA.replace('An invoice', 'A receipt'),
      loaded: SCHEMA,
    });
    const stale = await send(blueprintPath(blueprintArn), 'PUT', {
      stage: 'LIVE',
      schema: SCHEMA,
      loaded: SCHEMA,
    });
    const after = await read();

    // Assert
    expect(before?.kmsKeyId).toContain(keyId);
    expect(saved.status, JSON.stringify(saved.body)).toBe(HTTP_OK);
    expect(stale.status).toBe(HTTP_CONFLICT);
    expect(after).toEqual({
      ...before,
      schema: SCHEMA.replace('An invoice', 'A receipt'),
      lastModifiedTime: after?.lastModifiedTime,
    });
  });

  it(
    'should keep the settings of a project that no form shows when its description changes',
    async () => {
      // Arrange
      const keyId = await createLiveKmsKey(app, uniqueName('lc-bedrock-build'));
      createdKeyIds.push(keyId);
      const { projectArn = '' } = await dataAutomation().send(
        new CreateDataAutomationProjectCommand({
          projectName: uniqueName('lc-bedrock-build-kms'),
          projectStage: 'LIVE',
          standardOutputConfiguration: {
            document: {
              extraction: { granularity: { types: ['WORD'] }, boundingBox: { state: 'ENABLED' } },
            },
          },
          overrideConfiguration: { document: { splitter: { state: 'ENABLED' } } },
          encryptionConfiguration: { kmsKeyId: keyId, kmsEncryptionContext: { team: 'lc' } },
        }),
      );
      createdProjectArns.push(projectArn);
      await waitForProject(projectArn);
      const read = async () =>
        (await dataAutomation().send(new GetDataAutomationProjectCommand({ projectArn }))).project;
      const before = await read();

      // Act
      const saved = await send(projectPath(projectArn), 'PATCH', { description: 'Changed' });
      await waitForProject(projectArn);
      const after = await read();

      // Assert
      expect(saved.status, JSON.stringify(saved.body)).toBe(HTTP_OK);
      expect(before?.kmsKeyId).toContain(keyId);
      expect(after).toEqual({
        ...before,
        projectDescription: 'Changed',
        lastModifiedTime: after?.lastModifiedTime,
      });
    },
    WAIT_TIMEOUT_MS,
  );

  it(
    'should create a project, edit it, add a blueprint and delete it',
    async () => {
      // Arrange
      const invoice = await createBlueprint('lc-bedrock-build-invoice');
      const photo = await createBlueprint('lc-bedrock-build-photo', 'IMAGE');
      const name = uniqueName('lc-bedrock-build-project');

      // Act
      const created = await send('/data-automation/projects', 'POST', {
        name,
        description: 'Playground live test',
        standardOutput: STANDARD_OUTPUT,
        blueprintArns: [invoice.arn],
      });

      // Assert
      expect(created.status, JSON.stringify(created.body)).toBe(HTTP_CREATED);
      const { project } = created.body as { project: ProjectDto };
      createdProjectArns.push(project.arn);
      expect(project).toMatchObject({ name, stage: 'LIVE', type: 'ASYNC' });
      const settled = await waitForProject(project.arn);
      expect(settled.status).toBe('COMPLETED');
      expect(settled.standardOutput).toEqual(STANDARD_OUTPUT);
      expect(settled.blueprints.map((item) => item.arn)).toEqual([invoice.arn]);

      const listed = await send('/data-automation/projects');
      const summaries = (listed.body as { projects: ProjectSummaryDto[] }).projects;
      expect(summaries.find((summary) => summary.arn === project.arn)).toMatchObject({
        description: 'Playground live test',
      });

      const edited = await send(projectPath(project.arn), 'PATCH', {
        description: 'Edited',
        standardOutput: {
          ...STANDARD_OUTPUT,
          video: {
            ...STANDARD_OUTPUT.video,
            extractionCategories: ['CONTENT_MODERATION', 'LOGOS'],
          },
        },
        blueprintArns: [],
      });
      expect(edited.status, JSON.stringify(edited.body)).toBe(HTTP_OK);
      const afterEdit = await waitForProject(project.arn);
      expect(afterEdit).toMatchObject({ description: 'Edited', stage: 'LIVE', blueprints: [] });
      expect(afterEdit.standardOutput.video.extractionCategories).toEqual([
        'CONTENT_MODERATION',
        'LOGOS',
      ]);

      const added = await send(`${projectPath(project.arn)}/blueprints`, 'POST', {
        blueprintArns: [photo.arn, invoice.arn],
      });
      expect(added.status).toBe(HTTP_NO_CONTENT);
      const afterAdd = await waitForProject(project.arn);
      expect(afterAdd.description).toBe('Edited');
      expect(afterAdd.blueprints.map((item) => item.arn)).toEqual([photo.arn, invoice.arn]);

      const duplicate = await send('/data-automation/projects', 'POST', {
        name,
        standardOutput: STANDARD_OUTPUT,
      });
      expect(duplicate.status).toBe(HTTP_CONFLICT);

      expect((await send(projectPath(project.arn), 'DELETE')).status).toBe(HTTP_NO_CONTENT);
      createdProjectArns.splice(createdProjectArns.indexOf(project.arn), 1);
      expect((await send(projectPath(project.arn))).status).toBe(HTTP_NOT_FOUND);
    },
    WAIT_TIMEOUT_MS,
  );

  it(
    'should run an evaluation on a built-in dataset, write its results and delete it',
    async () => {
      // Act
      const job = await createJob('lc-bedrock-build-eval');

      // Assert
      expect(job).toMatchObject({
        jobType: 'Automated',
        models: [{ modelIdentifier: NOVA_PRO_ID }],
        datasetMetricConfigs: [{ datasetName: 'Builtin.BoolQ', datasetS3Uri: null }],
        outputS3Uri: `s3://${bucketName}/results/`,
      });
      const finished = await waitForJob(job.arn, (status) => FINAL_JOB_STATUSES.has(status));
      expect(finished.status).toBe('Completed');
      const listed = await send('/evaluation-jobs');
      const jobs = (listed.body as { evaluationJobs: EvaluationJobSummaryDto[] }).evaluationJobs;
      expect(jobs.find((candidate) => candidate.arn === job.arn)).toMatchObject({
        status: 'Completed',
        modelIdentifiers: [NOVA_PRO_ID],
        taskTypes: ['QuestionAndAnswer'],
      });
      const objects = await app.request(
        `/api/s3/buckets/${bucketName}/objects?prefix=${encodeURIComponent(`results/${job.name}/`)}`,
      );
      expect(await objects.text()).toContain(`results/${job.name}/${job.id}/`);
      const { report } = (await send(`${jobPath(job.arn)}/report`)).body as {
        report: EvaluationReportDto;
      };
      expect(report.results).toHaveLength(1);
      expect(report.results[0]).toMatchObject({
        modelIdentifier: NOVA_PRO_ID,
        taskType: 'QuestionAndAnswer',
        datasetName: 'Builtin.BoolQ',
        unreadableCount: 0,
      });
      expect(report.results[0]?.metrics.map(({ metricName }) => metricName)).toContain(
        'Builtin.Accuracy',
      );
      expect(report.results[0]?.records[0]?.prompt).toBeTruthy();
      expect((await send(`${jobPath(job.arn)}/stop`, 'POST')).status).toBe(HTTP_BAD_REQUEST);

      const deleted = await send('/evaluation-jobs/batch-delete', 'POST', { jobArns: [job.arn] });
      expect(deleted.status).toBe(HTTP_OK);
      expect(
        (deleted.body as DeleteEvaluationJobsResultDto).deleted.map((item) => item.arn),
      ).toEqual([job.arn]);
      createdJobArns.splice(createdJobArns.indexOf(job.arn), 1);
      await sleep(POLL_INTERVAL_MS);
      expect((await send(jobPath(job.arn))).status).toBe(HTTP_NOT_FOUND);
    },
    WAIT_TIMEOUT_MS + POLL_INTERVAL_MS * 10,
  );

  it.each([
    { name: 'responses of a model of your own', source: { type: 'ownModelResponses', name: 'm' } },
    {
      name: 'a knowledge base',
      source: {
        type: 'knowledgeBase',
        knowledgeBaseId: 'ABCDEFGHIJ',
        responseModelIdentifier: NOVA_PRO_ID,
        retrieval: { numberOfResults: 3, filter: { key: 'a', operator: 'equals', value: 'b' } },
      },
    },
  ])(
    'should run an evaluation of $name with a judge and keep its tags',
    async ({ source }) => {
      // Arrange
      const dataset = {
        taskType: 'QuestionAndAnswer',
        name: 'prompts',
        s3Uri: `s3://${bucketName}/${DATASET_KEY}`,
        metricNames: ['Builtin.Correctness', 'Tone'],
      };
      const metric = { name: 'Tone', instructions: 'Rate {{prediction}}' };

      // Act
      const job = await createJob('lc-br-judge', {
        source,
        datasets: [dataset],
        evaluatorModelIdentifier: NOVA_PRO_ID,
        customMetrics: { evaluatorModelIdentifier: NOVA_PRO_ID, metrics: [metric] },
        tags: { team: 'lc' },
      });
      const saved = await send(`${jobPath(job.arn)}/tags`, 'PUT', { tags: { team: 'new' } });
      const finished = await waitForJob(job.arn, (status) => FINAL_JOB_STATUSES.has(status));

      // Assert
      expect(saved.status).toBe(HTTP_NO_CONTENT);
      expect(finished).toMatchObject({
        status: 'Completed',
        evaluatorModelIdentifiers: [NOVA_PRO_ID],
        customMetrics: [{ ...metric, ratingScale: [] }],
      });
      expect((await send(`${jobPath(job.arn)}/tags`)).body).toEqual({ tags: { team: 'new' } });
      expect((await send(`${jobPath(job.arn)}/report`)).body).toEqual({ report: { results: [] } });
      const isRag = source.type === 'knowledgeBase';
      const type = isRag ? 'RagEvaluation' : 'ModelEvaluation';
      const { body } = await send(`/evaluation-jobs?applicationType=${type}`);
      const { evaluationJobs } = body as { evaluationJobs: EvaluationJobSummaryDto[] };
      expect(evaluationJobs.find(({ arn }) => arn === job.arn)).toMatchObject({
        knowledgeBaseIds: isRag ? ['ABCDEFGHIJ'] : [],
        ownResponsesNames: isRag ? [] : ['m'],
      });
    },
    WAIT_TIMEOUT_MS,
  );

  it('should list a job that was made without a type in the tab that fits', async () => {
    // Arrange
    const make = async (inferenceConfig: EvaluationInferenceConfig) => {
      const { jobArn = '' } = await createLiveBedrockContext()
        .bedrock()
        .send(
          new CreateEvaluationJobCommand({
            jobName: uniqueName('lc-bedrock-build-untyped'),
            roleArn,
            evaluationConfig: {
              automated: {
                datasetMetricConfigs: [
                  {
                    taskType: 'QuestionAndAnswer',
                    dataset: {
                      name: 'own',
                      datasetLocation: { s3Uri: `s3://${bucketName}/${DATASET_KEY}` },
                    },
                    metricNames: ['Builtin.Correctness'],
                  },
                ],
                evaluatorModelConfig: {
                  bedrockEvaluatorModels: [{ modelIdentifier: NOVA_PRO_ID }],
                },
              },
            },
            inferenceConfig,
            outputDataConfig: { s3Uri: `s3://${bucketName}/results/` },
          }),
        );
      createdJobArns.push(jobArn);
      return jobArn;
    };
    const modelJob = await make({ models: [{ bedrockModel: { modelIdentifier: NOVA_PRO_ID } }] });
    const ragJob = await make({
      ragConfigs: [
        {
          precomputedRagSourceConfig: {
            retrieveSourceConfig: { ragSourceIdentifier: 'mine' },
          },
        },
      ],
    });
    const listed = async (type: string) => {
      const { body } = await send(`/evaluation-jobs?applicationType=${type}`);
      const { evaluationJobs } = body as { evaluationJobs: EvaluationJobSummaryDto[] };
      return evaluationJobs.map(({ arn }) => arn).filter((arn) => [modelJob, ragJob].includes(arn));
    };

    // Act
    const tabs = [await listed('ModelEvaluation'), await listed('RagEvaluation')];
    const details = await send(jobPath(ragJob));

    // Assert
    expect(tabs).toEqual([[modelJob], [ragJob]]);
    expect(details.body).toMatchObject({ evaluationJob: { applicationType: 'RagEvaluation' } });
  });
});
