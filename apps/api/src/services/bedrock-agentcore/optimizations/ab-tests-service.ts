import {
  type ABTestEvaluationConfig,
  type ABTestExecutionStatus,
  type ABTestSummary,
  CreateABTestCommand,
  DeleteABTestCommand,
  GetABTestCommand,
  type GetABTestResponse,
  ListABTestsCommand,
  UpdateABTestCommand,
  type Variant,
} from '@aws-sdk/client-bedrock-agentcore';
import { GetGatewayCommand } from '@aws-sdk/client-bedrock-agentcore-control';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { readBack } from '../../shared/read-back.js';
import type { AgentCoreContext } from '../agentcore-context.js';
import { listOf, toIsoString } from '../identity-memory/identity-memory-format.js';

/** What a user can set. The fourth status of the service is NOT_STARTED. */
export const EXECUTION_STATUSES = [
  'RUNNING',
  'PAUSED',
  'STOPPED',
] as const satisfies readonly ABTestExecutionStatus[];

const CONTROL = 'C';
const TREATMENT = 'T1';
const ALL_TRAFFIC = 100;

export interface AbTestSummaryDto {
  id: string;
  arn: string;
  name: string;
  description: string | null;
  status: string | null;
  executionStatus: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

interface TargetReference {
  targetName: string;
}

interface BundleReference {
  bundleArn: string;
  versionId: string;
}

/**
 * What one variant runs: a target of the gateway, or one version of a configuration bundle. The
 * service also stores both for one variant, which no form makes but the SDK and the CLI can.
 */
export type AbTestCandidate =
  | ({ type: 'TARGET' } & TargetReference)
  | ({ type: 'BUNDLE' } & BundleReference)
  | ({ type: 'TARGET_AND_BUNDLE' } & TargetReference & BundleReference);

/** The service replaces the variants as a whole. A stored variant can lack its candidate. */
export interface AbTestVariants<Candidate = AbTestCandidate | null> {
  control: Candidate;
  treatment: Candidate;
  /** The control gets the rest of the traffic. */
  treatmentPercentage: number;
}

/** The ARN of one evaluation configuration for both variants, or one ARN for each. */
export interface AbTestEvaluation {
  sharedArn: string | null;
  controlArn: string | null;
  treatmentArn: string | null;
}

export interface AbTestDto extends AbTestSummaryDto {
  gatewayId: string;
  variants: AbTestVariants;
  targetPath: string | null;
  evaluation: AbTestEvaluation;
  roleArn: string | null;
  startedAt: string | null;
  stoppedAt: string | null;
}

export interface AbTestSettings {
  name: string;
  description?: string;
  variants: AbTestVariants<AbTestCandidate>;
  /** Null for every path of the gateway. */
  targetPath?: string | null;
  evaluation: AbTestEvaluation;
  roleArn: string;
}

export interface CreateAbTestInput extends AbTestSettings {
  gatewayId: string;
  isStarted?: boolean;
}

/** A missing setting stays as it is. */
export interface UpdateAbTestInput extends Partial<AbTestSettings> {
  executionStatus?: (typeof EXECUTION_STATUSES)[number];
  /**
   * The same settings, as the page was opened with them. Only these are compared, so a test that
   * was started or stopped elsewhere does not block a change of its settings.
   */
  loaded?: Partial<AbTestDto>;
}

function toSummaryDto(test: ABTestSummary | GetABTestResponse): AbTestSummaryDto {
  return {
    id: test.abTestId ?? '',
    arn: test.abTestArn ?? '',
    name: test.name ?? '',
    description: test.description ?? null,
    status: test.status ?? null,
    executionStatus: test.executionStatus ?? null,
    createdAt: toIsoString(test.createdAt),
    updatedAt: toIsoString(test.updatedAt),
  };
}

function toCandidate(variant: Variant | undefined): AbTestCandidate | null {
  const { target, configurationBundle } = variant?.variantConfiguration ?? {};
  const targetName = target?.name ?? '';
  const { bundleArn = '', bundleVersion: versionId = '' } = configurationBundle ?? {};
  if (target && configurationBundle) {
    return { type: 'TARGET_AND_BUNDLE', targetName, bundleArn, versionId };
  }
  if (target) return { type: 'TARGET', targetName };
  return configurationBundle ? { type: 'BUNDLE', bundleArn, versionId } : null;
}

function toEvaluation(config: ABTestEvaluationConfig | undefined): AbTestEvaluation {
  const configurations = listOf(config?.perVariantOnlineEvaluationConfig);
  const arnOf = (variant: string) =>
    configurations.find(({ name }) => name === variant)?.onlineEvaluationConfigArn ?? null;
  return {
    sharedArn: config?.onlineEvaluationConfigArn ?? null,
    controlArn: arnOf(CONTROL),
    treatmentArn: arnOf(TREATMENT),
  };
}

function toDto(test: GetABTestResponse): AbTestDto {
  const variantOf = (variant: string) => test.variants?.find(({ name }) => name === variant);
  return {
    ...toSummaryDto(test),
    gatewayId: test.gatewayArn?.split('/').at(-1) ?? '',
    variants: {
      control: toCandidate(variantOf(CONTROL)),
      treatment: toCandidate(variantOf(TREATMENT)),
      treatmentPercentage: variantOf(TREATMENT)?.weight ?? 0,
    },
    targetPath: test.gatewayFilter?.targetPaths?.[0] ?? null,
    evaluation: toEvaluation(test.evaluationConfig),
    roleArn: test.roleArn ?? null,
    startedAt: toIsoString(test.startedAt),
    stoppedAt: toIsoString(test.stoppedAt),
  };
}

function toVariant(name: string, weight: number, candidate: AbTestCandidate): Variant {
  return {
    name,
    weight,
    variantConfiguration: {
      ...(candidate.type === 'BUNDLE' ? {} : { target: { name: candidate.targetName } }),
      ...(candidate.type === 'TARGET'
        ? {}
        : {
            configurationBundle: {
              bundleArn: candidate.bundleArn,
              bundleVersion: candidate.versionId,
            },
          }),
    },
  };
}

function toVariants({
  control,
  treatment,
  treatmentPercentage,
}: AbTestVariants<AbTestCandidate>): Variant[] {
  return [
    toVariant(CONTROL, ALL_TRAFFIC - treatmentPercentage, control),
    toVariant(TREATMENT, treatmentPercentage, treatment),
  ];
}

function toEvaluationConfig({
  sharedArn,
  controlArn,
  treatmentArn,
}: AbTestEvaluation): ABTestEvaluationConfig {
  if (sharedArn) return { onlineEvaluationConfigArn: sharedArn };
  return {
    perVariantOnlineEvaluationConfig: [
      { name: CONTROL, onlineEvaluationConfigArn: controlArn ?? '' },
      { name: TREATMENT, onlineEvaluationConfigArn: treatmentArn ?? '' },
    ],
  };
}

/** The service takes no empty list of paths, but a filter without one matches every path. */
function toGatewayFilter(targetPath: string | null | undefined) {
  if (targetPath === undefined) return undefined;
  return targetPath === null ? {} : { targetPaths: [targetPath] };
}

export async function listAbTests(context: AgentCoreContext): Promise<AbTestSummaryDto[]> {
  const tests: AbTestSummaryDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context.data().send(new ListABTestsCommand({ nextToken }));
    tests.push(...listOf(response.abTests).map(toSummaryDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return tests;
}

export async function getAbTest(context: AgentCoreContext, id: string): Promise<AbTestDto> {
  return toDto(await context.data().send(new GetABTestCommand({ abTestId: id })));
}

/** The gateway is read first: the emulator would take one that does not exist. */
export async function createAbTest(
  context: AgentCoreContext,
  input: CreateAbTestInput,
): Promise<AbTestDto> {
  const { gatewayArn } = await context
    .control()
    .send(new GetGatewayCommand({ gatewayIdentifier: input.gatewayId }));
  const { abTestId = '' } = await context.data().send(
    new CreateABTestCommand({
      name: input.name,
      description: input.description,
      gatewayArn,
      variants: toVariants(input.variants),
      gatewayFilter: toGatewayFilter(input.targetPath ?? undefined),
      evaluationConfig: toEvaluationConfig(input.evaluation),
      roleArn: input.roleArn,
      enableOnCreate: input.isStarted ?? false,
    }),
  );
  return readBack('The A/B test was created', () => getAbTest(context, abTestId));
}

export async function updateAbTest(
  context: AgentCoreContext,
  id: string,
  { loaded, variants, targetPath, evaluation, ...changes }: UpdateAbTestInput,
): Promise<AbTestDto> {
  if (loaded) {
    const current = await getAbTest(context, id);
    const fields = Object.keys(loaded) as (keyof AbTestDto)[];
    const compared = Object.fromEntries(fields.map((field) => [field, current[field]]));
    assertLoadedState(`A/B test ${current.name}`, loaded, compared);
  }
  await context.data().send(
    new UpdateABTestCommand({
      ...changes,
      abTestId: id,
      variants: variants && toVariants(variants),
      gatewayFilter: toGatewayFilter(targetPath),
      evaluationConfig: evaluation && toEvaluationConfig(evaluation),
    }),
  );
  return readBack('The A/B test was updated', () => getAbTest(context, id));
}

export async function deleteAbTest(context: AgentCoreContext, id: string): Promise<void> {
  await context.data().send(new DeleteABTestCommand({ abTestId: id }));
}
