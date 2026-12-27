import {
  type AutomatedReasoningPolicyBuildResultAssets,
  type AutomatedReasoningPolicyBuildResultAssetType,
  type AutomatedReasoningPolicyDefinitionQualityReport,
  type AutomatedReasoningPolicyScenario,
  DeleteAutomatedReasoningPolicyBuildWorkflowCommand,
  GetAutomatedReasoningPolicyBuildWorkflowResultAssetsCommand,
} from '@aws-sdk/client-bedrock';
import type { BedrockContext } from '../bedrock-context.js';
import { refuseOldState } from '../shared/refuse-old-state.js';
import {
  type PolicyDefinitionDto,
  resolvePolicyArn,
  toPolicyDefinitionDto,
} from './automated-reasoning-service.js';

export interface QualityReportDto {
  typeCount: number;
  variableCount: number;
  ruleCount: number;
  unusedTypes: string[];
  unusedTypeValues: Array<{ typeName: string; valueName: string }>;
  unusedVariables: string[];
  /** Rule ids. */
  conflictingRules: string[];
  disjointRuleSets: Array<{ variables: string[]; rules: string[] }>;
}

export interface PolicyScenarioDto {
  /** The formal logic (SMT-LIB). */
  expression: string;
  /** The same in natural language. */
  alternateExpression: string;
  expectedResult: string;
  ruleIds: string[];
}

export interface SourceDocumentSummaryDto {
  assetId: string;
  name: string;
}

/** Null for what this build didn't make. */
export interface BuildResultsDto {
  definition: PolicyDefinitionDto | null;
  qualityReport: QualityReportDto | null;
  scenarios: PolicyScenarioDto[] | null;
  sourceDocuments: SourceDocumentSummaryDto[];
}

export interface SourceDocumentDto {
  name: string;
  /** "txt" or "pdf". */
  contentType: string;
  contentBase64: string;
}

/** A build of one policy. */
export interface BuildReference {
  policyId: string;
  buildWorkflowId: string;
}

function toQualityReportDto(
  report: AutomatedReasoningPolicyDefinitionQualityReport,
): QualityReportDto {
  return {
    typeCount: report.typeCount ?? 0,
    variableCount: report.variableCount ?? 0,
    ruleCount: report.ruleCount ?? 0,
    unusedTypes: report.unusedTypes ?? [],
    unusedTypeValues: (report.unusedTypeValues ?? []).map(({ typeName, valueName }) => ({
      typeName: typeName ?? '',
      valueName: valueName ?? '',
    })),
    unusedVariables: report.unusedVariables ?? [],
    conflictingRules: report.conflictingRules ?? [],
    disjointRuleSets: (report.disjointRuleSets ?? []).map(({ variables, rules }) => ({
      variables: variables ?? [],
      rules: rules ?? [],
    })),
  };
}

function toScenarioDto(scenario: AutomatedReasoningPolicyScenario): PolicyScenarioDto {
  return {
    expression: scenario.expression ?? '',
    alternateExpression: scenario.alternateExpression ?? '',
    expectedResult: scenario.expectedResult ?? '',
    ruleIds: scenario.ruleIds ?? [],
  };
}

type AssetReader = (
  assetType: AutomatedReasoningPolicyBuildResultAssetType,
  assetId?: string,
) => Promise<AutomatedReasoningPolicyBuildResultAssets | undefined>;

async function assetReader(
  context: BedrockContext,
  { policyId, buildWorkflowId }: BuildReference,
): Promise<AssetReader> {
  const policyArn = await resolvePolicyArn(context, policyId);
  return async (assetType, assetId) => {
    const response = await context.bedrock().send(
      new GetAutomatedReasoningPolicyBuildWorkflowResultAssetsCommand({
        policyArn,
        buildWorkflowId,
        assetType,
        assetId,
      }),
    );
    return response.buildWorkflowAssets;
  };
}

/** What a completed build made. Its manifest names the assets; reading another one is a 404. */
export async function getBuildResults(
  context: BedrockContext,
  build: BuildReference,
): Promise<BuildResultsDto> {
  const readAsset = await assetReader(context, build);
  const entries = (await readAsset('ASSET_MANIFEST'))?.assetManifest?.entries ?? [];
  const readListed: AssetReader = async (assetType) =>
    entries.some((entry) => entry.assetType === assetType) ? readAsset(assetType) : undefined;
  const [definition, qualityReport, scenarios] = await Promise.all([
    readListed('POLICY_DEFINITION'),
    readListed('QUALITY_REPORT'),
    readListed('POLICY_SCENARIOS'),
  ]);
  return {
    definition: definition?.policyDefinition
      ? toPolicyDefinitionDto(definition.policyDefinition)
      : null,
    qualityReport: qualityReport?.qualityReport
      ? toQualityReportDto(qualityReport.qualityReport)
      : null,
    scenarios: scenarios?.policyScenarios?.policyScenarios?.map(toScenarioDto) ?? null,
    sourceDocuments: entries
      .filter((entry) => entry.assetType === 'SOURCE_DOCUMENT')
      .map((entry) => ({ assetId: entry.assetId ?? '', name: entry.assetName ?? '' })),
  };
}

export async function getSourceDocument(
  context: BedrockContext,
  build: BuildReference,
  assetId: string,
): Promise<SourceDocumentDto> {
  const readAsset = await assetReader(context, build);
  const document = (await readAsset('SOURCE_DOCUMENT', assetId))?.document;
  return {
    name: document?.documentName ?? '',
    contentType: document?.documentContentType ?? '',
    contentBase64: Buffer.from(document?.document ?? []).toString('base64'),
  };
}

/** `updatedAt` is the build's as the page shows it; Bedrock refuses the delete of a changed one. */
export async function deleteBuildWorkflow(
  context: BedrockContext,
  { policyId, buildWorkflowId }: BuildReference,
  updatedAt: string,
): Promise<void> {
  const policyArn = await resolvePolicyArn(context, policyId);
  await refuseOldState(
    'The build changed since you opened this page. Nothing was deleted. The page shows it as it is now.',
    () =>
      context.bedrock().send(
        new DeleteAutomatedReasoningPolicyBuildWorkflowCommand({
          policyArn,
          buildWorkflowId,
          lastUpdatedAt: new Date(updatedAt),
        }),
      ),
  );
}
