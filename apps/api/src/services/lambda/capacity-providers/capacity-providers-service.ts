import {
  CreateCapacityProviderCommand,
  DeleteCapacityProviderCommand,
  GetCapacityProviderCommand,
  type CapacityProvider as LambdaCapacityProvider,
  type CapacityProviderScalingConfig,
  paginateListCapacityProviders,
  paginateListFunctionVersionsByCapacityProvider,
  type TargetTrackingScalingPolicy,
  UpdateCapacityProviderCommand,
} from '@aws-sdk/client-lambda';
import { type RoleChoice, withRole } from '../execution-role/new-role.js';
import { normalizeLambdaDate } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';

const OPERATOR_POLICY_ARN = 'arn:aws:iam::aws:policy/AWSLambdaManagedEC2ResourceOperator';
const CPU_METRIC = 'LambdaCapacityProviderAverageCPUUtilization';

export interface CapacityProvider {
  name: string;
  arn: string;
  state: string;
  subnetIds: string[];
  securityGroupIds: string[];
  operatorRoleArn: string;
  architecture: string | null;
  /** Empty lists let Lambda choose the instance types. */
  allowedInstanceTypes: string[];
  excludedInstanceTypes: string[];
  maxVCpuCount: number | null;
  /** Null while Lambda scales on its own. */
  targetCpuUtilization: number | null;
  kmsKeyArn: string | null;
  lastModified: string | null;
}

export interface CapacityProviderDetail extends CapacityProvider {
  functionVersions: { functionArn: string; state: string | null }[];
}

export interface CapacityProviderScaling {
  maxVCpuCount?: number;
  /** Null lets Lambda choose the scaling policy. */
  targetCpuUtilization: number | null;
}

export interface CreateCapacityProviderInput extends CapacityProviderScaling {
  name: string;
  subnetIds: string[];
  securityGroupIds: string[];
  operatorRole: RoleChoice;
  architecture: 'x86_64' | 'arm64';
  allowedInstanceTypes: string[];
  excludedInstanceTypes: string[];
  kmsKeyArn?: string;
  tags: Record<string, string>;
}

/** What is left out stays as it is. */
export interface CapacityProviderScalingUpdate {
  /** Null goes back to Lambda's default. */
  maxVCpuCount?: number | null;
  targetCpuUtilization?: number | null;
}

function isCpuPolicy(policy: TargetTrackingScalingPolicy): boolean {
  return policy.PredefinedMetricType === CPU_METRIC;
}

function toCapacityProvider(provider: LambdaCapacityProvider | undefined): CapacityProvider {
  const arn = provider?.CapacityProviderArn ?? '';
  const instances = provider?.InstanceRequirements;
  const scaling = provider?.CapacityProviderScalingConfig;
  return {
    name: arn.slice(arn.lastIndexOf(':') + 1),
    arn,
    state: provider?.State ?? '',
    subnetIds: provider?.VpcConfig?.SubnetIds ?? [],
    securityGroupIds: provider?.VpcConfig?.SecurityGroupIds ?? [],
    operatorRoleArn: provider?.PermissionsConfig?.CapacityProviderOperatorRoleArn ?? '',
    architecture: instances?.Architectures?.[0] ?? null,
    allowedInstanceTypes: instances?.AllowedInstanceTypes ?? [],
    excludedInstanceTypes: instances?.ExcludedInstanceTypes ?? [],
    maxVCpuCount: scaling?.MaxVCpuCount ?? null,
    targetCpuUtilization:
      scaling?.ScalingMode === 'Manual'
        ? (scaling.ScalingPolicies?.find(isCpuPolicy)?.TargetValue ?? null)
        : null,
    kmsKeyArn: provider?.KmsKeyArn ?? null,
    lastModified: normalizeLambdaDate(provider?.LastModified),
  };
}

/** Lambda replaces the scaling as a whole, so the changes go on top of the current one. */
function toScalingConfig(
  { maxVCpuCount, targetCpuUtilization }: CapacityProviderScalingUpdate,
  current: CapacityProviderScalingConfig = {},
): CapacityProviderScalingConfig {
  const config = {
    ...current,
    ...(maxVCpuCount !== undefined && { MaxVCpuCount: maxVCpuCount ?? undefined }),
  };
  if (targetCpuUtilization === undefined) return config;
  if (targetCpuUtilization === null) {
    return { ...config, ScalingMode: 'Auto', ScalingPolicies: undefined };
  }
  const otherPolicies = (current.ScalingPolicies ?? []).filter((policy) => !isCpuPolicy(policy));
  return {
    ...config,
    ScalingMode: 'Manual',
    ScalingPolicies: [
      { PredefinedMetricType: CPU_METRIC, TargetValue: targetCpuUtilization },
      ...otherPolicies,
    ],
  };
}

/** Lambda refuses an empty list where the setting is left out. */
function whenFilled(items: string[]): string[] | undefined {
  return items.length > 0 ? items : undefined;
}

export async function listCapacityProviders(context: LambdaContext): Promise<CapacityProvider[]> {
  const providers: CapacityProvider[] = [];
  for await (const page of paginateListCapacityProviders({ client: context.lambda() }, {})) {
    providers.push(...(page.CapacityProviders ?? []).map(toCapacityProvider));
  }
  return providers;
}

export async function getCapacityProvider(
  context: LambdaContext,
  name: string,
): Promise<CapacityProviderDetail> {
  const { CapacityProvider: provider } = await context
    .lambda()
    .send(new GetCapacityProviderCommand({ CapacityProviderName: name }));
  const functionVersions: CapacityProviderDetail['functionVersions'] = [];
  const pages = paginateListFunctionVersionsByCapacityProvider(
    { client: context.lambda() },
    { CapacityProviderName: name },
  );
  for await (const page of pages) {
    for (const { FunctionArn: functionArn = '', State: state } of page.FunctionVersions ?? []) {
      functionVersions.push({ functionArn, state: state ?? null });
    }
  }
  return { ...toCapacityProvider(provider), functionVersions };
}

export async function createCapacityProvider(
  context: LambdaContext,
  input: CreateCapacityProviderInput,
): Promise<CapacityProvider> {
  const newRole = { resourceName: input.name, managedPolicyArn: OPERATOR_POLICY_ARN };
  return withRole(context, input.operatorRole, newRole, async (roleArn) => {
    const { CapacityProvider: provider } = await context.lambda().send(
      new CreateCapacityProviderCommand({
        CapacityProviderName: input.name,
        VpcConfig: { SubnetIds: input.subnetIds, SecurityGroupIds: input.securityGroupIds },
        PermissionsConfig: { CapacityProviderOperatorRoleArn: roleArn },
        InstanceRequirements: {
          Architectures: [input.architecture],
          AllowedInstanceTypes: whenFilled(input.allowedInstanceTypes),
          ExcludedInstanceTypes: whenFilled(input.excludedInstanceTypes),
        },
        CapacityProviderScalingConfig: toScalingConfig(input),
        KmsKeyArn: input.kmsKeyArn,
        Tags: input.tags,
      }),
    );
    return toCapacityProvider(provider);
  });
}

export async function updateCapacityProvider(
  context: LambdaContext,
  name: string,
  changes: CapacityProviderScalingUpdate,
): Promise<CapacityProvider> {
  const { CapacityProvider: current } = await context
    .lambda()
    .send(new GetCapacityProviderCommand({ CapacityProviderName: name }));
  const { CapacityProvider: provider } = await context.lambda().send(
    new UpdateCapacityProviderCommand({
      CapacityProviderName: name,
      CapacityProviderScalingConfig: toScalingConfig(
        changes,
        current?.CapacityProviderScalingConfig,
      ),
    }),
  );
  return toCapacityProvider(provider);
}

export async function deleteCapacityProvider(context: LambdaContext, name: string): Promise<void> {
  await context.lambda().send(new DeleteCapacityProviderCommand({ CapacityProviderName: name }));
}
