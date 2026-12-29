import {
  type CloudFormationClient,
  DescribeStackDriftDetectionStatusCommand,
  DetectStackDriftCommand,
  paginateDescribeStackResourceDrifts,
  type PropertyDifference,
  type StackResourceDrift,
} from '@aws-sdk/client-cloudformation';
import { withMissingStack } from './cloudformation-errors.js';
import {
  findSecretResources,
  isSecretPath,
  MASKED_VALUE,
  maskedParameterKeys,
  type SecretAttributes,
  secretAttributesOf,
} from './no-echo.js';
import { toTime } from './stack-mappers.js';
import type { StacksService } from './stacks-service.js';
import type { TemplatesService } from './templates-service.js';

export interface DriftDetectionDto {
  id: string;
  status: string;
  statusReason: string | null;
  stackDriftStatus: string | null;
  driftedResourceCount: number | null;
  startedTime: string | null;
}

export interface PropertyDifferenceDto {
  path: string;
  expected: string | null;
  actual: string | null;
  type: string;
}

export interface ResourceDriftDto {
  logicalId: string;
  physicalId: string | null;
  type: string;
  status: string;
  checkedTime: string | null;
  differences: PropertyDifferenceDto[];
}

interface ServiceDependencies {
  getClient: () => CloudFormationClient;
  stacks: Pick<StacksService, 'describeStack'>;
  templates: Pick<TemplatesService, 'getTemplate'>;
}

/**
 * CloudFormation answers such a reference as it is in the template. The emulator still compares it
 * with the value in the resource, and so answers a secret that no parameter holds.
 */
const SECRET_REFERENCE = /\{\{resolve:(?:secretsmanager|ssm-secure):/;

function toActualValue({ ActualValue, ExpectedValue }: PropertyDifference): string | null {
  if (ActualValue === undefined) return null;
  return SECRET_REFERENCE.test(ExpectedValue ?? '') ? MASKED_VALUE : ActualValue;
}

function toResourceDrift(drift: StackResourceDrift, secrets: SecretAttributes): ResourceDriftDto {
  return {
    logicalId: drift.LogicalResourceId ?? '',
    physicalId: drift.PhysicalResourceId ?? null,
    type: drift.ResourceType ?? '',
    status: drift.StackResourceDriftStatus ?? '',
    checkedTime: toTime(drift.Timestamp),
    differences: (drift.PropertyDifferences ?? []).map((difference) => {
      const path = difference.PropertyPath ?? '';
      const isSecret = isSecretPath(`/Properties${path}`, secrets);
      return {
        path,
        expected: isSecret ? MASKED_VALUE : (difference.ExpectedValue ?? null),
        actual: isSecret ? MASKED_VALUE : toActualValue(difference),
        type: difference.DifferenceType ?? '',
      };
    }),
  };
}

export function createDriftService({ getClient, stacks, templates }: ServiceDependencies) {
  async function detectDrift(stackId: string): Promise<{ id: string }> {
    const response = await withMissingStack(() =>
      getClient().send(new DetectStackDriftCommand({ StackName: stackId })),
    );
    return { id: response.StackDriftDetectionId ?? '' };
  }

  async function getDriftDetection(detectionId: string): Promise<DriftDetectionDto> {
    // An unknown detection is worded like a missing stack
    const detection = await withMissingStack(() =>
      getClient().send(
        new DescribeStackDriftDetectionStatusCommand({ StackDriftDetectionId: detectionId }),
      ),
    );
    return {
      id: detection.StackDriftDetectionId ?? detectionId,
      status: detection.DetectionStatus ?? '',
      statusReason: detection.DetectionStatusReason ?? null,
      stackDriftStatus: detection.StackDriftStatus ?? null,
      driftedResourceCount: detection.DriftedStackResourceCount ?? null,
      startedTime: toTime(detection.Timestamp),
    };
  }

  async function listResourceDrifts(stackId: string): Promise<ResourceDriftDto[]> {
    const drifts: StackResourceDrift[] = [];
    await withMissingStack(async () => {
      for await (const page of paginateDescribeStackResourceDrifts(
        { client: getClient() },
        { StackName: stackId },
      )) {
        drifts.push(...(page.StackResourceDrifts ?? []));
      }
    });
    const stack = await stacks.describeStack(stackId);
    const secretKeys = maskedParameterKeys(stack.Parameters);
    const template =
      secretKeys.length > 0 ? (await templates.getTemplate({ stackId }, 'Processed')).body : '';
    const secrets = findSecretResources(template, secretKeys);
    return drifts.map((drift) =>
      toResourceDrift(drift, secretAttributesOf(secrets, drift.LogicalResourceId ?? '')),
    );
  }

  return { detectDrift, getDriftDetection, listResourceDrifts };
}

export type DriftService = ReturnType<typeof createDriftService>;
