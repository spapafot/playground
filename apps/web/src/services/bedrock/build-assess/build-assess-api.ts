import { request } from '../../../api/client';
import { BEDROCK_API_PATH } from '../bedrock-api';
import type { SaveTagsInput, Tags } from '../bedrock-types';
import type {
  Blueprint,
  BlueprintStage,
  BlueprintSummary,
  BlueprintVersion,
  CopyBlueprintStageInput,
  CreateBlueprintInput,
  CreateEvaluationJobInput,
  CreateProjectInput,
  DeleteEvaluationJobsResult,
  EvaluationApplicationType,
  EvaluationJob,
  EvaluationJobSummary,
  EvaluationReport,
  Project,
  ProjectSummary,
  TaggedResource,
  UpdateBlueprintInput,
  UpdateProjectInput,
} from './build-assess-types';

const DATA_AUTOMATION_PATH = `${BEDROCK_API_PATH}/data-automation`;
const PROJECTS_PATH = `${DATA_AUTOMATION_PATH}/projects`;
const BLUEPRINTS_PATH = `${DATA_AUTOMATION_PATH}/blueprints`;
const EVALUATION_JOBS_PATH = `${BEDROCK_API_PATH}/evaluation-jobs`;

export function projectApiPath(arn: string): string {
  return `${PROJECTS_PATH}/${encodeURIComponent(arn)}`;
}

export function blueprintApiPath(arn: string): string {
  return `${BLUEPRINTS_PATH}/${encodeURIComponent(arn)}`;
}

export function evaluationJobApiPath(arn: string): string {
  return `${EVALUATION_JOBS_PATH}/${encodeURIComponent(arn)}`;
}

export async function getDataAutomationTags(resource: TaggedResource, arn: string): Promise<Tags> {
  const path = `${DATA_AUTOMATION_PATH}/${resource}/${encodeURIComponent(arn)}/tags`;
  return (await request<{ tags: Tags }>(path)).tags;
}

export function setDataAutomationTags(
  resource: TaggedResource,
  arn: string,
  input: SaveTagsInput,
): Promise<void> {
  const path = `${DATA_AUTOMATION_PATH}/${resource}/${encodeURIComponent(arn)}/tags`;
  return request<void>(path, { method: 'PUT', body: input });
}

export async function listProjects(): Promise<ProjectSummary[]> {
  return (await request<{ projects: ProjectSummary[] }>(PROJECTS_PATH)).projects;
}

export async function getProject(arn: string): Promise<Project> {
  return (await request<{ project: Project }>(projectApiPath(arn))).project;
}

export async function createProject(input: CreateProjectInput): Promise<Project> {
  const body = await request<{ project: Project }>(PROJECTS_PATH, { method: 'POST', body: input });
  return body.project;
}

export async function updateProject(arn: string, input: UpdateProjectInput): Promise<Project> {
  const body = await request<{ project: Project }>(projectApiPath(arn), {
    method: 'PATCH',
    body: input,
  });
  return body.project;
}

export function deleteProject(arn: string): Promise<void> {
  return request<void>(projectApiPath(arn), { method: 'DELETE' });
}

export function addBlueprintsToProject(arn: string, blueprintArns: string[]): Promise<void> {
  return request<void>(`${projectApiPath(arn)}/blueprints`, {
    method: 'POST',
    body: { blueprintArns },
  });
}

export async function listBlueprints(): Promise<BlueprintSummary[]> {
  return (await request<{ blueprints: BlueprintSummary[] }>(BLUEPRINTS_PATH)).blueprints;
}

export async function getBlueprint(arn: string): Promise<Blueprint> {
  return (await request<{ blueprint: Blueprint }>(blueprintApiPath(arn))).blueprint;
}

export async function createBlueprint(input: CreateBlueprintInput): Promise<Blueprint> {
  const body = await request<{ blueprint: Blueprint }>(BLUEPRINTS_PATH, {
    method: 'POST',
    body: input,
  });
  return body.blueprint;
}

export async function updateBlueprintSchema(
  arn: string,
  input: UpdateBlueprintInput,
): Promise<Blueprint> {
  const body = await request<{ blueprint: Blueprint }>(blueprintApiPath(arn), {
    method: 'PUT',
    body: input,
  });
  return body.blueprint;
}

export async function copyBlueprintStage(
  arn: string,
  input: CopyBlueprintStageInput,
): Promise<Blueprint> {
  const body = await request<{ blueprint: Blueprint }>(`${blueprintApiPath(arn)}/stage-copies`, {
    method: 'POST',
    body: input,
  });
  return body.blueprint;
}

export function deleteBlueprint(arn: string): Promise<void> {
  return request<void>(blueprintApiPath(arn), { method: 'DELETE' });
}

export async function listBlueprintVersions(arn: string): Promise<BlueprintVersion[]> {
  const body = await request<{ versions: BlueprintVersion[] }>(`${blueprintApiPath(arn)}/versions`);
  return body.versions;
}

/** `stage` is the one that was changed last: Bedrock makes a version of no other. */
export async function createBlueprintVersion(
  arn: string,
  stage: BlueprintStage,
): Promise<BlueprintVersion> {
  const body = await request<{ version: BlueprintVersion }>(`${blueprintApiPath(arn)}/versions`, {
    method: 'POST',
    body: { stage },
  });
  return body.version;
}

export function deleteBlueprintVersion(arn: string, version: string): Promise<void> {
  return request<void>(`${blueprintApiPath(arn)}/versions/${encodeURIComponent(version)}`, {
    method: 'DELETE',
  });
}

export async function listEvaluationJobs(
  applicationType: EvaluationApplicationType,
): Promise<EvaluationJobSummary[]> {
  const body = await request<{ evaluationJobs: EvaluationJobSummary[] }>(
    `${EVALUATION_JOBS_PATH}?applicationType=${applicationType}`,
  );
  return body.evaluationJobs;
}

export async function getEvaluationJob(arn: string): Promise<EvaluationJob> {
  const body = await request<{ evaluationJob: EvaluationJob }>(evaluationJobApiPath(arn));
  return body.evaluationJob;
}

export async function getEvaluationReport(arn: string): Promise<EvaluationReport> {
  const body = await request<{ report: EvaluationReport }>(`${evaluationJobApiPath(arn)}/report`);
  return body.report;
}

export async function createEvaluationJob(input: CreateEvaluationJobInput): Promise<EvaluationJob> {
  const body = await request<{ evaluationJob: EvaluationJob }>(EVALUATION_JOBS_PATH, {
    method: 'POST',
    body: input,
  });
  return body.evaluationJob;
}

export function stopEvaluationJob(arn: string): Promise<void> {
  return request<void>(`${evaluationJobApiPath(arn)}/stop`, { method: 'POST' });
}

export async function getEvaluationJobTags(arn: string): Promise<Tags> {
  const body = await request<{ tags: Tags }>(`${evaluationJobApiPath(arn)}/tags`);
  return body.tags;
}

export function setEvaluationJobTags(arn: string, input: SaveTagsInput): Promise<void> {
  return request<void>(`${evaluationJobApiPath(arn)}/tags`, { method: 'PUT', body: input });
}

export function deleteEvaluationJobs(jobArns: string[]): Promise<DeleteEvaluationJobsResult> {
  return request<DeleteEvaluationJobsResult>(`${EVALUATION_JOBS_PATH}/batch-delete`, {
    method: 'POST',
    body: { jobArns },
  });
}
