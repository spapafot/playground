import {
  type BlueprintItem,
  CreateDataAutomationProjectCommand,
  type DataAutomationProject,
  type DataAutomationProjectSummary,
  DeleteDataAutomationProjectCommand,
  GetDataAutomationProjectCommand,
  ListDataAutomationProjectsCommand,
  UpdateDataAutomationProjectCommand,
} from '@aws-sdk/client-bedrock-data-automation';
import type { BedrockContext } from '../bedrock-context.js';
import { arnResourceId, settledExceptNotFound, toIsoString } from './build-assess-format.js';
import {
  fromStandardOutputConfiguration,
  type StandardOutputSettings,
  toStandardOutputConfiguration,
} from './standard-output.js';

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

function toBlueprintItemDto(item: BlueprintItem): ProjectBlueprintDto {
  const arn = item.blueprintArn ?? '';
  return {
    arn,
    id: arnResourceId(arn),
    stage: item.blueprintStage ?? null,
    version: item.blueprintVersion ?? null,
  };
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

/** Blueprints already in the project keep their stage and version. */
function blueprintItems(
  blueprintArns: readonly string[],
  current: readonly BlueprintItem[],
): BlueprintItem[] {
  const unique = [...new Set(blueprintArns)];
  return unique.map(
    (blueprintArn) =>
      current.find((item) => item.blueprintArn === blueprintArn) ?? { blueprintArn },
  );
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
 * UpdateDataAutomationProject replaces the whole configuration: a member left out is cleared
 * (the description, the blueprints). The update sends no stage, so the project keeps its own,
 * and it keeps the override settings the form does not show.
 */
export async function updateProject(
  context: BedrockContext,
  arn: string,
  input: ProjectInput,
): Promise<ProjectDto> {
  const current = await readProject(context, arn);
  await context.dataAutomation().send(
    new UpdateDataAutomationProjectCommand({
      projectArn: arn,
      projectDescription: input.description || undefined,
      standardOutputConfiguration: toStandardOutputConfiguration(input.standardOutput),
      customOutputConfiguration: {
        ...current.customOutputConfiguration,
        blueprints: blueprintItems(
          input.blueprintArns,
          current.customOutputConfiguration?.blueprints ?? [],
        ),
      },
      overrideConfiguration: current.overrideConfiguration,
      dataAutomationLibraryConfiguration: current.dataAutomationLibraryConfiguration,
    }),
  );
  return getProject(context, arn);
}

/** The console's "Add to project": the project's own configuration plus the new blueprints. */
export async function addBlueprintsToProject(
  context: BedrockContext,
  arn: string,
  blueprintArns: readonly string[],
): Promise<void> {
  const current = await readProject(context, arn);
  const currentItems = current.customOutputConfiguration?.blueprints ?? [];
  const currentArns = currentItems.flatMap((item) =>
    item.blueprintArn ? [item.blueprintArn] : [],
  );
  await context.dataAutomation().send(
    new UpdateDataAutomationProjectCommand({
      projectArn: arn,
      projectDescription: current.projectDescription || undefined,
      standardOutputConfiguration: current.standardOutputConfiguration ?? {},
      customOutputConfiguration: {
        ...current.customOutputConfiguration,
        blueprints: blueprintItems([...currentArns, ...blueprintArns], currentItems),
      },
      overrideConfiguration: current.overrideConfiguration,
      dataAutomationLibraryConfiguration: current.dataAutomationLibraryConfiguration,
    }),
  );
}

export async function deleteProject(context: BedrockContext, arn: string): Promise<void> {
  await context.dataAutomation().send(new DeleteDataAutomationProjectCommand({ projectArn: arn }));
}
