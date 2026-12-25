import {
  AttachRolePolicyCommand,
  CreateRoleCommand,
  DeleteRoleCommand,
  DetachRolePolicyCommand,
  IAMClient,
} from '@aws-sdk/client-iam';
import {
  CreateCapacityProviderCommand,
  DeleteCapacityProviderCommand,
  GetCapacityProviderCommand,
  LambdaClient,
  ListCapacityProvidersCommand,
  ListFunctionVersionsByCapacityProviderCommand,
  UpdateCapacityProviderCommand,
} from '@aws-sdk/client-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { apiError } from '../lambda-common.js';
import {
  callRoute,
  createTestLambdaContext,
  TEST_ACCOUNT_ID,
  TEST_FUNCTION_ARN,
  TEST_REGION,
  TEST_ROLE_ARN,
  withApiErrors,
} from '../lambda-test-context.js';
import { createCapacityProvidersRoutes } from './routes.js';

const lambdaMock = mockClient(LambdaClient);
const iamMock = mockClient(IAMClient);
const routes = withApiErrors(createCapacityProvidersRoutes(createTestLambdaContext()));

const PROVIDER_NAME = 'my-provider';
const PROVIDER_PATH = `/capacity-providers/${PROVIDER_NAME}`;
const PROVIDER_ARN = `arn:aws:lambda:${TEST_REGION}:${TEST_ACCOUNT_ID}:capacity-provider:${PROVIDER_NAME}`;
const OPERATOR_POLICY_ARN = 'arn:aws:iam::aws:policy/AWSLambdaManagedEC2ResourceOperator';
const MAX_VCPUS = 100;
const TARGET_CPU = 60;
const CPU_METRIC = 'LambdaCapacityProviderAverageCPUUtilization' as const;
const GPU_METRIC = 'LambdaCapacityProviderAverageGPUUtilization' as const;

const AWS_PROVIDER = {
  CapacityProviderArn: PROVIDER_ARN,
  State: 'Active' as const,
  VpcConfig: { SubnetIds: ['subnet-1'], SecurityGroupIds: ['sg-1'] },
  PermissionsConfig: { CapacityProviderOperatorRoleArn: TEST_ROLE_ARN },
  InstanceRequirements: {
    Architectures: ['arm64' as const],
    AllowedInstanceTypes: ['m8g.large'],
  },
  CapacityProviderScalingConfig: { MaxVCpuCount: MAX_VCPUS, ScalingMode: 'Auto' as const },
  LastModified: '2026-11-14T17:12:16.268+0000',
};
const PROVIDER = {
  name: PROVIDER_NAME,
  arn: PROVIDER_ARN,
  state: 'Active',
  subnetIds: ['subnet-1'],
  securityGroupIds: ['sg-1'],
  operatorRoleArn: TEST_ROLE_ARN,
  architecture: 'arm64',
  allowedInstanceTypes: ['m8g.large'],
  excludedInstanceTypes: [],
  maxVCpuCount: MAX_VCPUS,
  targetCpuUtilization: null,
  kmsKeyArn: null,
  lastModified: '2026-11-14T17:12:16.268Z',
};
const NEW_PROVIDER = {
  name: PROVIDER_NAME,
  subnetIds: ['subnet-1'],
  securityGroupIds: ['sg-1'],
  operatorRole: { type: 'existing', roleArn: TEST_ROLE_ARN },
};

beforeEach(() => {
  lambdaMock.reset();
  iamMock.reset();
});

describe('capacity providers routes', () => {
  it('should list every page of capacity providers', async () => {
    // Arrange
    lambdaMock
      .on(ListCapacityProvidersCommand)
      .resolvesOnce({ CapacityProviders: [AWS_PROVIDER], NextMarker: 'next' })
      .resolvesOnce({
        CapacityProviders: [{ ...AWS_PROVIDER, CapacityProviderArn: `${PROVIDER_ARN}-2` }],
      });

    // Act
    const response = await callRoute(routes, '/capacity-providers');

    // Assert
    expect(response.body).toEqual({
      capacityProviders: [
        PROVIDER,
        { ...PROVIDER, name: `${PROVIDER_NAME}-2`, arn: `${PROVIDER_ARN}-2` },
      ],
    });
  });

  it('should show a capacity provider with the function versions that run on it', async () => {
    // Arrange
    const versionArn = `${TEST_FUNCTION_ARN}:1`;
    lambdaMock.on(GetCapacityProviderCommand).resolves({ CapacityProvider: AWS_PROVIDER });
    lambdaMock.on(ListFunctionVersionsByCapacityProviderCommand).resolves({
      FunctionVersions: [{ FunctionArn: versionArn, State: 'Active' }],
    });

    // Act
    const response = await callRoute(routes, PROVIDER_PATH);

    // Assert
    expect(response.body).toEqual({
      capacityProvider: {
        ...PROVIDER,
        functionVersions: [{ functionArn: versionArn, state: 'Active' }],
      },
    });
  });

  it('should create a capacity provider and let Lambda choose what is left out', async () => {
    // Arrange
    lambdaMock.on(CreateCapacityProviderCommand).resolves({ CapacityProvider: AWS_PROVIDER });

    // Act
    const response = await callRoute(routes, '/capacity-providers', 'POST', NEW_PROVIDER);

    // Assert
    expect(response).toEqual({ status: 201, body: { capacityProvider: PROVIDER } });
    expect(lambdaMock.commandCalls(CreateCapacityProviderCommand)[0]?.args[0].input).toEqual({
      CapacityProviderName: PROVIDER_NAME,
      VpcConfig: { SubnetIds: ['subnet-1'], SecurityGroupIds: ['sg-1'] },
      PermissionsConfig: { CapacityProviderOperatorRoleArn: TEST_ROLE_ARN },
      InstanceRequirements: {
        Architectures: ['x86_64'],
        AllowedInstanceTypes: undefined,
        ExcludedInstanceTypes: undefined,
      },
      CapacityProviderScalingConfig: { MaxVCpuCount: undefined, ScalingMode: 'Auto' },
      KmsKeyArn: undefined,
      Tags: {},
    });
  });

  it('should create the operator role and remove it when the provider is refused', async () => {
    // Arrange
    iamMock.on(CreateRoleCommand).resolves({ Role: { Arn: TEST_ROLE_ARN } as never });
    iamMock.on(AttachRolePolicyCommand).resolves({});
    iamMock.on(DetachRolePolicyCommand).resolves({});
    iamMock.on(DeleteRoleCommand).resolves({});
    lambdaMock
      .on(CreateCapacityProviderCommand)
      .rejects(apiError('ResourceConflictException', 409, 'Exists'));

    // Act
    const response = await callRoute(routes, '/capacity-providers', 'POST', {
      ...NEW_PROVIDER,
      operatorRole: { type: 'create' },
    });

    // Assert
    expect(response.status).toBe(409);
    const attached = iamMock.commandCalls(AttachRolePolicyCommand)[0]?.args[0].input;
    expect(attached?.PolicyArn).toBe(OPERATOR_POLICY_ARN);
    const deleted = iamMock.commandCalls(DeleteRoleCommand)[0]?.args[0].input;
    expect(deleted?.RoleName).toBe(attached?.RoleName);
  });

  it.each([
    [{ maxVCpuCount: 200 }, { MaxVCpuCount: 200, ScalingMode: 'Manual' }],
    [{ maxVCpuCount: null }, { ScalingMode: 'Manual' }],
  ])(
    'should keep the scaling policies when only the maximum changes (%j)',
    async (body, config) => {
      // Arrange
      const ScalingPolicies = [
        { PredefinedMetricType: CPU_METRIC, TargetValue: TARGET_CPU },
        { PredefinedMetricType: GPU_METRIC, TargetValue: 70 },
      ];
      lambdaMock.on(GetCapacityProviderCommand).resolves({
        CapacityProvider: {
          ...AWS_PROVIDER,
          CapacityProviderScalingConfig: {
            MaxVCpuCount: MAX_VCPUS,
            ScalingMode: 'Manual',
            ScalingPolicies,
          },
        },
      });
      lambdaMock.on(UpdateCapacityProviderCommand).resolves({ CapacityProvider: AWS_PROVIDER });

      // Act
      const response = await callRoute(routes, PROVIDER_PATH, 'PATCH', body);

      // Assert
      expect(response.status).toBe(200);
      const input = lambdaMock.commandCalls(UpdateCapacityProviderCommand)[0]?.args[0].input;
      expect(input?.CapacityProviderScalingConfig).toEqual({ ...config, ScalingPolicies });
    },
  );

  it('should change the CPU target and keep the other scaling policies', async () => {
    // Arrange
    const gpuPolicy = { PredefinedMetricType: GPU_METRIC, TargetValue: 70 };
    lambdaMock.on(GetCapacityProviderCommand).resolves({
      CapacityProvider: {
        ...AWS_PROVIDER,
        CapacityProviderScalingConfig: { ScalingMode: 'Manual', ScalingPolicies: [gpuPolicy] },
      },
    });
    lambdaMock.on(UpdateCapacityProviderCommand).resolves({ CapacityProvider: AWS_PROVIDER });

    // Act
    await callRoute(routes, PROVIDER_PATH, 'PATCH', { targetCpuUtilization: TARGET_CPU });

    // Assert
    const input = lambdaMock.commandCalls(UpdateCapacityProviderCommand)[0]?.args[0].input;
    expect(input?.CapacityProviderScalingConfig).toEqual({
      ScalingMode: 'Manual',
      ScalingPolicies: [{ PredefinedMetricType: CPU_METRIC, TargetValue: TARGET_CPU }, gpuPolicy],
    });
  });

  it('should set a CPU target as a manual scaling policy', async () => {
    // Arrange
    lambdaMock.on(GetCapacityProviderCommand).resolves({ CapacityProvider: AWS_PROVIDER });
    lambdaMock.on(UpdateCapacityProviderCommand).resolves({ CapacityProvider: AWS_PROVIDER });

    // Act
    await callRoute(routes, PROVIDER_PATH, 'PATCH', {
      maxVCpuCount: MAX_VCPUS,
      targetCpuUtilization: TARGET_CPU,
    });

    // Assert
    const input = lambdaMock.commandCalls(UpdateCapacityProviderCommand)[0]?.args[0].input;
    expect(input?.CapacityProviderScalingConfig).toEqual({
      MaxVCpuCount: MAX_VCPUS,
      ScalingMode: 'Manual',
      ScalingPolicies: [
        {
          PredefinedMetricType: 'LambdaCapacityProviderAverageCPUUtilization',
          TargetValue: TARGET_CPU,
        },
      ],
    });
  });

  it('should refuse allowed and excluded instance types together', async () => {
    const response = await callRoute(routes, '/capacity-providers', 'POST', {
      ...NEW_PROVIDER,
      allowedInstanceTypes: ['m8g.large'],
      excludedInstanceTypes: ['t3.*'],
    });

    expect(response.status).toBe(400);
  });

  it('should answer 204 after a delete', async () => {
    lambdaMock.on(DeleteCapacityProviderCommand).resolves({});

    const response = await callRoute(routes, PROVIDER_PATH, 'DELETE');

    expect(response).toEqual({ status: 204, body: null });
  });
});
