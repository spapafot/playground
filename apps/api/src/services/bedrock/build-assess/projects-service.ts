import {
  type BlueprintItem,
  CreateDataAutomationProjectCommand,
  type CustomOutputConfiguration,
  type DataAutomationProject,
  type DataAutomationProjectSummary,
  DeleteDataAutomationProjectCommand,
  GetDataAutomationProjectCommand,
  ListDataAutomationProjectsCommand,
  UpdateDataAutomationProjectCommand,
  type UpdateDataAutomationProjectCommandInput,
} from '@aws-sdk/client-bedrock-data-automation';
import { applyListEdit, assertLoadedState } from '../../shared/loaded-state.js';
import type { BedrockContext } from '../bedrock-context.js';
import { arnResourceId, settledExceptNotFound, toIsoString } from './build-assess-format.js';
import {
  fromStandardOutputConfiguration,
  type StandardOutputSettings,
  toStandardOutputConfiguration,
} from './standard-output.js';
import { applyStandardOutputEdit, withStandardOutput } from './standard-output-edit.js';

export interface ProjectBlueprintDto {
  arn: string;
  id: string;
  stage: string | null;
  version: string | null;
}

export interface ProjectSummaryDto {
  arn: string;
  /** The last segment of the ARN, the console's "Project Id". */
  id: string;
  name: string;
  description: string | null;
  stage: string | null;
  type: string | null;
  /** IN_PROGRESS for about a second after a create, update or delete, then COMPLETED. */
  status: string | null;
  /** A project can use one library. */
  libraryArn: string | null;
  createdAt: string | null;
  lastModifiedAt: string | null;
}

export interface ProjectDto extends ProjectSummaryDto {
  standardOutput: StandardOutputSettings;
  blueprints: ProjectBlueprintDto[];
}

export interface ProjectInput {
  description?: string;
  standardOutput: StandardOutputSettings;
  blueprintArns: string[];
}

export interface CreateProjectInput extends ProjectInput {
  name: string;
}

/** What to change in a project. A field that is left out stays as it is. */
export interface UpdateProjectInput extends Partial<ProjectInput> {
  /** The settings the form was opened with: only what the user changed in them is saved. */
  loaded?: Partial<Pick<ProjectInput, 'standardOutput' | 'blueprintArns'>>;
}

export interface SetProjectLibraryInput {
  /** null takes the library out of the project. */
  libraryArn: string | null;
  /** The library that the page showed. Another one that came since then is not replaced. */
  loaded?: string | null;
}

function toBlueprintItemDto(item: BlueprintItem): ProjectBlueprintDto {
  const arn = item.blueprintArn ?? '';
  return {
    arn,
    id: arnResourceId(arn),
    stage: item.blueprintStage ?? null,
    version: item.blueprintVersion ?? null,
  };
}

function libraryArnOf(project: DataAutomationProject): string | null {
  return project.dataAutomationLibraryConfiguration?.libraries?.[0]?.libraryArn ?? null;
}

export function toProjectDto(project: DataAutomationProject): ProjectDto {
  const arn = project.projectArn ?? '';
  return {
    arn,
    id: arnResourceId(arn),
    name: project.projectName ?? arnResourceId(arn),
    description: project.projectDescription || null,
    stage: project.projectStage ?? null,
    type: project.projectType ?? null,
    status: project.status ?? null,
    libraryArn: libraryArnOf(project),
    createdAt: toIsoString(project.creationTime),
    lastModifiedAt: toIsoString(project.lastModifiedTime),
    standardOutput: fromStandardOutputConfiguration(project.standardOutputConfiguration),
    blueprints: (project.customOutputConfiguration?.blueprints ?? []).map(toBlueprintItemDto),
  };
}

function toSummaryDto(project: ProjectDto): ProjectSummaryDto {
  return {
    arn: project.arn,
    id: project.id,
    name: project.name,
    description: project.description,
    stage: project.stage,
    type: project.type,
    status: project.status,
    libraryArn: project.libraryArn,
    createdAt: project.createdAt,
    lastModifiedAt: project.lastModifiedAt,
  };
}

async function readProject(
  context: BedrockContext,
  projectArn: string,
): Promise<DataAutomationProject> {
  // Without a stage the emulator answers the project in whichever stage it is
  const response = await context
    .dataAutomation()
    .send(new GetDataAutomationProjectCommand({ projectArn }));
  if (!response.project)
    throw new Error(`GetDataAutomationProject answered no project for ${projectArn}`);
  return response.project;
}

/**
 * Both stages. The list holds no description, status or last modified time, so each project is
 * read too.
 */
export async function listProjects(context: BedrockContext): Promise<ProjectSummaryDto[]> {
  const summaries: DataAutomationProjectSummary[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context
      .dataAutomation()
      .send(new ListDataAutomationProjectsCommand({ projectStageFilter: 'ALL', nextToken }));
    summaries.push(...(response.projects ?? []));
    nextToken = response.nextToken;
  } while (nextToken);
  const projects = await settledExceptNotFound(
    summaries.map((summary) => readProject(context, summary.projectArn ?? '')),
  );
  return projects.map((project) => toSummaryDto(toProjectDto(project)));
}

export async function getProject(context: BedrockContext, arn: string): Promise<ProjectDto> {
  return toProjectDto(await readProject(context, arn));
}

/**
 * Blueprints already in the project keep their stage and version. One can be there twice, in two
 * versions, and then both entries stay.
 */
function blueprintItems(
  blueprintArns: readonly string[],
  current: readonly BlueprintItem[],
): BlueprintItem[] {
  const added = new Set(blueprintArns);
  const kept = current.filter(({ blueprintArn = '' }) => added.has(blueprintArn));
  for (const { blueprintArn = '' } of kept) added.delete(blueprintArn);
  return [...kept, ...[...added].map((blueprintArn) => ({ blueprintArn }))];
}

/** Created without a stage, so the project is LIVE, as Bedrock's default. */
export async function createProject(
  context: BedrockContext,
  input: CreateProjectInput,
): Promise<ProjectDto> {
  const blueprints = blueprintItems(input.blueprintArns, []);
  const response = await context.dataAutomation().send(
    new CreateDataAutomationProjectCommand({
      projectName: input.name,
      projectDescription: input.description || undefined,
      standardOutputConfiguration: toStandardOutputConfiguration(input.standardOutput),
      customOutputConfiguration: blueprints.length > 0 ? { blueprints } : undefined,
    }),
  );
  return getProject(context, response.projectArn ?? '');
}

/**
 * UpdateDataAutomationProject replaces the whole configuration and clears a member that a request
 * leaves out, so everything that does not change goes in as it is stored, with the settings that
 * the form does not show and the KMS key. The update sends no stage, so the project keeps its own.
 */
async function saveProject(
  context: BedrockContext,
  current: DataAutomationProject,
  changes: Partial<UpdateDataAutomationProjectCommandInput>,
): Promise<void> {
  const { kmsKeyId, kmsEncryptionContext } = current;
  await context.dataAutomation().send(
    new UpdateDataAutomationProjectCommand({
      projectArn: current.projectArn,
      projectDescription: current.projectDescription || undefined,
      standardOutputConfiguration: current.standardOutputConfiguration ?? {},
      customOutputConfiguration: current.customOutputConfiguration,
      overrideConfiguration: current.overrideConfiguration,
      dataAutomationLibraryConfiguration: current.dataAutomationLibraryConfiguration,
      encryptionConfiguration: kmsKeyId ? { kmsKeyId, kmsEncryptionContext } : undefined,
      ...changes,
    }),
  );
}

function blueprintArnsOf(project: DataAutomationProject): string[] {
  return (project.customOutputConfiguration?.blueprints ?? []).flatMap((item) =>
    item.blueprintArn ? [item.blueprintArn] : [],
  );
}

function withBlueprints(
  project: DataAutomationProject,
  blueprintArns: readonly string[],
): CustomOutputConfiguration {
  return {
    ...project.customOutputConfiguration,
    blueprints: blueprintItems(blueprintArns, project.customOutputConfiguration?.blueprints ?? []),
  };
}

/** Changes the fields that the input names; an empty description removes it. */
export async function updateProject(
  context: BedrockContext,
  arn: string,
  { description, standardOutput, blueprintArns, loaded }: UpdateProjectInput,
): Promise<ProjectDto> {
  const current = await readProject(context, arn);
  const changes: Partial<UpdateDataAutomationProjectCommandInput> = {};
  if (description !== undefined) changes.projectDescription = description || undefined;
  if (standardOutput) {
    const currentOutput = fromStandardOutputConfiguration(current.standardOutputConfiguration);
    changes.standardOutputConfiguration = withStandardOutput(
      current.standardOutputConfiguration,
      loaded?.standardOutput
        ? applyStandardOutputEdit(currentOutput, loaded.standardOutput, standardOutput)
        : standardOutput,
    );
  }
  if (blueprintArns) {
    const currentArns = blueprintArnsOf(current);
    changes.customOutputConfiguration = withBlueprints(
      current,
      applyListEdit(currentArns, loaded?.blueprintArns ?? currentArns, blueprintArns),
    );
  }
  await saveProject(context, current, changes);
  return getProject(context, arn);
}

/** The console's "Add to project": the project's own configuration plus the new blueprints. */
export async function addBlueprintsToProject(
  context: BedrockContext,
  arn: string,
  blueprintArns: readonly string[],
): Promise<void> {
  const current = await readProject(context, arn);
  await saveProject(context, current, {
    customOutputConfiguration: withBlueprints(current, [
      ...blueprintArnsOf(current),
      ...blueprintArns,
    ]),
  });
}

export async function setProjectLibrary(
  context: BedrockContext,
  arn: string,
  { libraryArn, loaded }: SetProjectLibraryInput,
): Promise<ProjectDto> {
  const current = await readProject(context, arn);
  assertLoadedState(
    `The library of project ${current.projectName ?? arnResourceId(arn)}`,
    loaded,
    libraryArnOf(current),
  );
  await saveProject(context, current, {
    dataAutomationLibraryConfiguration: { libraries: libraryArn ? [{ libraryArn }] : [] },
  });
  return getProject(context, arn);
}

export async function deleteProject(context: BedrockContext, arn: string): Promise<void> {
  await context.dataAutomation().send(new DeleteDataAutomationProjectCommand({ projectArn: arn }));
}
