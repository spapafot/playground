import {
  type CloudFormationClient,
  GetTemplateCommand,
  GetTemplateSummaryCommand,
  type GetTemplateSummaryOutput,
  type ParameterDeclaration,
  type TemplateStage,
} from '@aws-sdk/client-cloudformation';
import { withMissingStack } from './cloudformation-errors.js';

const INTERFACE_METADATA = 'AWS::CloudFormation::Interface';

export interface TemplateParameterDto {
  key: string;
  type: string;
  description: string | null;
  noEcho: boolean;
  /** Tells about the default of a NoEcho parameter too, whose value is never answered. */
  hasDefault: boolean;
  defaultValue: string | null;
  /** Empty when every value is allowed. */
  allowedValues: string[];
  /** The label from the metadata of the template. */
  label: string | null;
}

export interface ParameterGroupDto {
  label: string | null;
  keys: string[];
}

export interface TemplateSummaryDto {
  description: string | null;
  parameters: TemplateParameterDto[];
  /** How the template wants its parameters grouped. */
  parameterGroups: ParameterGroupDto[];
  capabilities: string[];
  capabilitiesReason: string | null;
  resourceTypes: string[];
  transforms: string[];
}

export interface TemplateDto {
  body: string;
  stages: string[];
}

/** Whose template to read: the one of the stack, or of one of its change sets. */
export interface TemplateOwner {
  stackId: string;
  changeSetId?: string | undefined;
}

export type TemplateSummarySource =
  | { kind: 'body'; body: string }
  | { kind: 'url'; url: string }
  | { kind: 'stack'; stackId: string };

interface TemplateInterface {
  ParameterGroups?: { Label?: { default?: string }; Parameters?: string[] }[];
  ParameterLabels?: Record<string, { default?: string }>;
}

function parseInterface(metadata: string | undefined): TemplateInterface {
  if (!metadata) return {};
  try {
    const parsed = JSON.parse(metadata) as Record<string, TemplateInterface | undefined>;
    return parsed[INTERFACE_METADATA] ?? {};
  } catch {
    return {};
  }
}

function toParameter(
  declaration: ParameterDeclaration,
  labels: TemplateInterface['ParameterLabels'],
): TemplateParameterDto {
  const key = declaration.ParameterKey ?? '';
  const noEcho = declaration.NoEcho ?? false;
  return {
    key,
    type: declaration.ParameterType ?? 'String',
    description: declaration.Description ?? null,
    noEcho,
    hasDefault: declaration.DefaultValue !== undefined,
    // CloudFormation answers the default of a NoEcho parameter in clear text
    defaultValue: noEcho ? null : (declaration.DefaultValue ?? null),
    allowedValues: noEcho ? [] : (declaration.ParameterConstraints?.AllowedValues ?? []),
    label: labels?.[key]?.default ?? null,
  };
}

export function toTemplateSummary(summary: GetTemplateSummaryOutput): TemplateSummaryDto {
  const { ParameterGroups, ParameterLabels } = parseInterface(summary.Metadata);
  return {
    description: summary.Description ?? null,
    parameters: (summary.Parameters ?? []).map((declaration) =>
      toParameter(declaration, ParameterLabels),
    ),
    parameterGroups: (Array.isArray(ParameterGroups) ? ParameterGroups : []).map((group) => ({
      label: group.Label?.default ?? null,
      keys: group.Parameters ?? [],
    })),
    capabilities: summary.Capabilities ?? [],
    capabilitiesReason: summary.CapabilitiesReason ?? null,
    resourceTypes: summary.ResourceTypes ?? [],
    transforms: summary.DeclaredTransforms ?? [],
  };
}

function toSummaryInput(source: TemplateSummarySource) {
  if (source.kind === 'body') return { TemplateBody: source.body };
  if (source.kind === 'url') return { TemplateURL: source.url };
  return { StackName: source.stackId };
}

export function createTemplatesService(getClient: () => CloudFormationClient) {
  async function getTemplate(owner: TemplateOwner, stage: TemplateStage): Promise<TemplateDto> {
    const response = await withMissingStack(() =>
      getClient().send(
        new GetTemplateCommand({
          StackName: owner.stackId,
          ChangeSetName: owner.changeSetId,
          TemplateStage: stage,
        }),
      ),
    );
    return { body: response.TemplateBody ?? '', stages: response.StagesAvailable ?? [] };
  }

  async function summarizeTemplate(source: TemplateSummarySource): Promise<TemplateSummaryDto> {
    const summary = await withMissingStack(() =>
      getClient().send(new GetTemplateSummaryCommand(toSummaryInput(source))),
    );
    return toTemplateSummary(summary);
  }

  return { getTemplate, summarizeTemplate };
}

export type TemplatesService = ReturnType<typeof createTemplatesService>;
