import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { bedrockKeys, useBedrockMutation } from '../bedrock-queries';
import type { SaveTagsInput, Tags } from '../bedrock-types';
import {
  addBlueprintsToProject,
  copyBlueprintStage,
  createBlueprint,
  createBlueprintVersion,
  createEvaluationJob,
  createProject,
  deleteBlueprint,
  deleteBlueprintVersion,
  deleteEvaluationJobs,
  deleteProject,
  getBlueprint,
  getDataAutomationTags,
  getEvaluationJob,
  getEvaluationJobTags,
  getEvaluationReport,
  getProject,
  listBlueprints,
  listBlueprintVersions,
  listEvaluationJobs,
  listProjects,
  setDataAutomationTags,
  setEvaluationJobTags,
  stopEvaluationJob,
  updateBlueprintSchema,
  updateProject,
} from './build-assess-api';
import { isEvaluationJobRunning, isProjectInProgress } from './build-assess-format';
import type {
  Blueprint,
  BlueprintStage,
  BlueprintSummary,
  BlueprintVersion,
  CopyBlueprintStageInput,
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

const DATA_AUTOMATION_KEY = bedrockKeys.area('data-automation');
const EVALUATIONS_KEY = bedrockKeys.area('evaluations');
const PROJECTS_KEY = [...DATA_AUTOMATION_KEY, 'projects'] as const;
const BLUEPRINTS_KEY = [...DATA_AUTOMATION_KEY, 'blueprints'] as const;
/** Projects settle in about a second, evaluation jobs in a few seconds. */
const PROJECT_REFRESH_MS = 2000;
const EVALUATION_REFRESH_MS = 3000;

export const buildAssessKeys = {
  dataAutomation: DATA_AUTOMATION_KEY,
  /** Under the key of the resource, so that they go when it is deleted. */
  dataAutomationTags: (resource: TaggedResource, arn: string) =>
    [...DATA_AUTOMATION_KEY, resource, arn, 'tags'] as const,
  projects: PROJECTS_KEY,
  projectList: [...PROJECTS_KEY, 'list'] as const,
  project: (arn: string) => [...PROJECTS_KEY, arn] as const,
  blueprints: BLUEPRINTS_KEY,
  blueprintList: [...BLUEPRINTS_KEY, 'list'] as const,
  blueprint: (arn: string) => [...BLUEPRINTS_KEY, arn] as const,
  blueprintVersions: (arn: string) => [...BLUEPRINTS_KEY, arn, 'versions'] as const,
  evaluations: EVALUATIONS_KEY,
  evaluationList: (applicationType: EvaluationApplicationType) =>
    [...EVALUATIONS_KEY, 'list', applicationType] as const,
  evaluation: (arn: string) => bedrockKeys.resource('evaluations', arn),
  evaluationReport: (arn: string) =>
    [...bedrockKeys.resource('evaluations', arn), 'report'] as const,
  evaluationTags: (arn: string) => [...bedrockKeys.resource('evaluations', arn), 'tags'] as const,
};

export function useDataAutomationTags(
  resource: TaggedResource,
  arn: string,
): UseQueryResult<Tags, ApiError> {
  return useQuery<Tags, ApiError>({
    queryKey: buildAssessKeys.dataAutomationTags(resource, arn),
    queryFn: () => getDataAutomationTags(resource, arn),
  });
}

export function useSetDataAutomationTags(resource: TaggedResource, arn: string) {
  return useBedrockMutation(
    (input: SaveTagsInput) => setDataAutomationTags(resource, arn, input),
    () => [buildAssessKeys.dataAutomationTags(resource, arn)],
  );
}

export function useProjects(): UseQueryResult<ProjectSummary[], ApiError> {
  return useQuery<ProjectSummary[], ApiError>({
    queryKey: buildAssessKeys.projectList,
    queryFn: listProjects,
    refetchInterval: (query) =>
      (query.state.data ?? []).some((project) => isProjectInProgress(project.status))
        ? PROJECT_REFRESH_MS
        : false,
  });
}

export function useProject(arn: string): UseQueryResult<Project, ApiError> {
  return useQuery<Project, ApiError>({
    queryKey: buildAssessKeys.project(arn),
    queryFn: () => getProject(arn),
    refetchInterval: (query) =>
      isProjectInProgress(query.state.data?.status ?? null) ? PROJECT_REFRESH_MS : false,
  });
}

export function useCreateProject() {
  return useBedrockMutation(createProject, () => [PROJECTS_KEY]);
}

export function useUpdateProject() {
  return useBedrockMutation(
    ({ arn, input }: { arn: string; input: UpdateProjectInput }) => updateProject(arn, input),
    () => [PROJECTS_KEY],
  );
}

export function useDeleteProject() {
  return useBedrockMutation(
    deleteProject,
    () => [PROJECTS_KEY],
    (arn) => [buildAssessKeys.project(arn)],
  );
}

export function useAddBlueprintsToProject() {
  return useBedrockMutation(
    ({ projectArn, blueprintArns }: { projectArn: string; blueprintArns: string[] }) =>
      addBlueprintsToProject(projectArn, blueprintArns),
    () => [PROJECTS_KEY],
  );
}

export function useBlueprints(): UseQueryResult<BlueprintSummary[], ApiError> {
  return useQuery<BlueprintSummary[], ApiError>({
    queryKey: buildAssessKeys.blueprintList,
    queryFn: listBlueprints,
  });
}

export function useBlueprint(arn: string): UseQueryResult<Blueprint, ApiError> {
  return useQuery<Blueprint, ApiError>({
    queryKey: buildAssessKeys.blueprint(arn),
    queryFn: () => getBlueprint(arn),
  });
}

export function useBlueprintVersions(arn: string): UseQueryResult<BlueprintVersion[], ApiError> {
  return useQuery<BlueprintVersion[], ApiError>({
    queryKey: buildAssessKeys.blueprintVersions(arn),
    queryFn: () => listBlueprintVersions(arn),
  });
}

export function useCreateBlueprint() {
  return useBedrockMutation(createBlueprint, () => [BLUEPRINTS_KEY]);
}

export function useUpdateBlueprintSchema() {
  return useBedrockMutation(
    ({ arn, ...input }: { arn: string } & UpdateBlueprintInput) =>
      updateBlueprintSchema(arn, input),
    () => [BLUEPRINTS_KEY],
  );
}

export function useCopyBlueprintStage() {
  return useBedrockMutation(
    ({ arn, ...input }: { arn: string } & CopyBlueprintStageInput) =>
      copyBlueprintStage(arn, input),
    () => [BLUEPRINTS_KEY],
  );
}

/** Projects list the blueprints they use, so they refresh too. */
export function useDeleteBlueprint() {
  return useBedrockMutation(
    deleteBlueprint,
    () => [BLUEPRINTS_KEY, PROJECTS_KEY],
    (arn) => [buildAssessKeys.blueprint(arn)],
  );
}

export function useCreateBlueprintVersion() {
  return useBedrockMutation(
    ({ arn, stage }: { arn: string; stage: BlueprintStage }) => createBlueprintVersion(arn, stage),
    () => [BLUEPRINTS_KEY],
  );
}

export function useDeleteBlueprintVersion() {
  return useBedrockMutation(
    ({ arn, version }: { arn: string; version: string }) => deleteBlueprintVersion(arn, version),
    () => [BLUEPRINTS_KEY],
  );
}

export function useEvaluationJobs(
  applicationType: EvaluationApplicationType,
): UseQueryResult<EvaluationJobSummary[], ApiError> {
  return useQuery<EvaluationJobSummary[], ApiError>({
    queryKey: buildAssessKeys.evaluationList(applicationType),
    queryFn: () => listEvaluationJobs(applicationType),
    refetchInterval: (query) =>
      (query.state.data ?? []).some((job) => isEvaluationJobRunning(job.status))
        ? EVALUATION_REFRESH_MS
        : false,
  });
}

export function useEvaluationJob(arn: string): UseQueryResult<EvaluationJob, ApiError> {
  return useQuery<EvaluationJob, ApiError>({
    queryKey: buildAssessKeys.evaluation(arn),
    queryFn: () => getEvaluationJob(arn),
    refetchInterval: (query) =>
      isEvaluationJobRunning(query.state.data?.status ?? null) ? EVALUATION_REFRESH_MS : false,
  });
}

/** Ask only for a job that ended: Bedrock writes the results at the end of the run. */
export function useEvaluationReport(arn: string): UseQueryResult<EvaluationReport, ApiError> {
  return useQuery<EvaluationReport, ApiError>({
    queryKey: buildAssessKeys.evaluationReport(arn),
    queryFn: () => getEvaluationReport(arn),
  });
}

export function useEvaluationJobTags(arn: string): UseQueryResult<Tags, ApiError> {
  return useQuery<Tags, ApiError>({
    queryKey: buildAssessKeys.evaluationTags(arn),
    queryFn: () => getEvaluationJobTags(arn),
  });
}

export function useSetEvaluationJobTags(arn: string) {
  return useBedrockMutation(
    (input: SaveTagsInput) => setEvaluationJobTags(arn, input),
    () => [buildAssessKeys.evaluationTags(arn)],
  );
}

/** A new role shows up in the service role picker of every Bedrock form. */
export function useCreateEvaluationJob() {
  return useBedrockMutation(createEvaluationJob, () => [EVALUATIONS_KEY, bedrockKeys.serviceRoles]);
}

export function useStopEvaluationJob() {
  return useBedrockMutation(stopEvaluationJob, () => [EVALUATIONS_KEY]);
}

export function useDeleteEvaluationJobs() {
  return useBedrockMutation(
    deleteEvaluationJobs,
    () => [EVALUATIONS_KEY],
    (arns) => arns.map((arn) => buildAssessKeys.evaluation(arn)),
  );
}
