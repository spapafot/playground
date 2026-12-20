import {
  CreateRoleCommand,
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  GetRoleCommand,
  IAMClient,
  ListRolePoliciesCommand,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import {
  CreateS3TableIntegrationCommand,
  DeleteS3TableIntegrationCommand,
  GetS3TableIntegrationCommand,
  ListS3TableIntegrationsCommand,
  ObservabilityAdminClient,
} from '@aws-sdk/client-observabilityadmin';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toApiError } from '../../../emulator/errors.js';
import { createS3TableIntegrationRoutes } from './s3-table-integrations-routes.js';
import {
  createS3TableIntegrationsService,
  S3_TABLE_INTEGRATION_ROLE_DESCRIPTION,
  type S3TableIntegrationsService,
} from './s3-table-integrations-service.js';

const observabilityAdminMock = mockClient(ObservabilityAdminClient);
const iamMock = mockClient(IAMClient);
const getObservabilityAdmin = () => new ObservabilityAdminClient({ region: 'us-east-1' });
const getIam = () => new IAMClient({ region: 'us-east-1' });

const INTEGRATION_ARN =
  'arn:aws:observabilityadmin:us-east-1:000000000000:s3tableintegration/0123456789abcdef';
const TABLE_BUCKET_ARN =
  'arn:aws:s3tables:us-east-1:000000000000:bucket/aws-cloudwatch-telemetry-0123456789abcdef';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/integration-role';
const KMS_KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/1234abcd-12ab-34cd-56ef-1234567890ab';
const CREATED_MS = Date.UTC(2026, 0, 2, 3, 4, 5);
const S3_MANAGED = { algorithm: 'AES256', kmsKeyArn: null } as const;

function storedIntegration() {
  return {
    Arn: INTEGRATION_ARN,
    RoleArn: ROLE_ARN,
    Status: 'ACTIVE' as const,
    Encryption: { SseAlgorithm: 'aws:kms' as const, KmsKeyArn: KMS_KEY_ARN },
    DestinationTableBucketArn: TABLE_BUCKET_ARN,
    CreatedTimeStamp: CREATED_MS,
  };
}

function createService() {
  return createS3TableIntegrationsService(getObservabilityAdmin, getIam);
}

beforeEach(() => {
  observabilityAdminMock.reset();
  iamMock.reset();
});

describe('createS3TableIntegrationsService', () => {
  it('should list each integration with the details its read reports', async () => {
    // Arrange
    observabilityAdminMock
      .on(ListS3TableIntegrationsCommand)
      .resolves({ IntegrationSummaries: [{ Arn: INTEGRATION_ARN, Status: 'ACTIVE' }] });
    observabilityAdminMock.on(GetS3TableIntegrationCommand).resolves(storedIntegration());

    // Act
    const integrations = await createService().listIntegrations();

    // Assert
    expect(integrations).toEqual([
      {
        arn: INTEGRATION_ARN,
        status: 'ACTIVE',
        roleArn: ROLE_ARN,
        encryption: { algorithm: 'aws:kms', kmsKeyArn: KMS_KEY_ARN },
        destinationTableBucketArn: TABLE_BUCKET_ARN,
        created: new Date(CREATED_MS).toISOString(),
      },
    ]);
  });

  it('should leave out an integration deleted between the list and its read', async () => {
    // Arrange
    observabilityAdminMock
      .on(ListS3TableIntegrationsCommand)
      .resolves({ IntegrationSummaries: [{ Arn: INTEGRATION_ARN, Status: 'DELETING' }] });
    observabilityAdminMock
      .on(GetS3TableIntegrationCommand)
      .rejects(
        Object.assign(new Error('Integration not found'), { name: 'ResourceNotFoundException' }),
      );

    // Act
    const integrations = await createService().listIntegrations();

    // Assert
    expect(integrations).toEqual([]);
  });

  it('should create an integration with an existing role and no new role', async () => {
    // Arrange
    observabilityAdminMock
      .on(ListS3TableIntegrationsCommand)
      .resolves({ IntegrationSummaries: [] });
    observabilityAdminMock.on(CreateS3TableIntegrationCommand).resolves({ Arn: INTEGRATION_ARN });
    observabilityAdminMock.on(GetS3TableIntegrationCommand).resolves(storedIntegration());

    // Act
    const integration = await createService().createIntegration({
      role: { roleArn: ROLE_ARN },
      encryption: { algorithm: 'aws:kms', kmsKeyArn: KMS_KEY_ARN },
    });

    // Assert
    expect(integration.arn).toBe(INTEGRATION_ARN);
    expect(
      observabilityAdminMock.commandCalls(CreateS3TableIntegrationCommand)[0]?.args[0].input,
    ).toEqual({
      RoleArn: ROLE_ARN,
      Encryption: { SseAlgorithm: 'aws:kms', KmsKeyArn: KMS_KEY_ARN },
    });
    expect(iamMock.calls()).toHaveLength(0);
  });

  it('should create a new role that CloudWatch Logs can assume before the integration', async () => {
    // Arrange
    observabilityAdminMock
      .on(ListS3TableIntegrationsCommand)
      .resolves({ IntegrationSummaries: [] });
    observabilityAdminMock.on(CreateS3TableIntegrationCommand).resolves({ Arn: INTEGRATION_ARN });
    observabilityAdminMock.on(GetS3TableIntegrationCommand).resolves(storedIntegration());
    iamMock.on(CreateRoleCommand).resolves({
      Role: {
        RoleName: 'new-role',
        Arn: ROLE_ARN,
        Path: '/',
        RoleId: 'id',
        CreateDate: new Date(),
      },
    });
    iamMock.on(PutRolePolicyCommand).resolves({});

    // Act
    await createService().createIntegration({
      role: { newRoleName: 'new-role' },
      encryption: S3_MANAGED,
    });

    // Assert
    const roleInput = iamMock.commandCalls(CreateRoleCommand)[0]?.args[0].input;
    expect(roleInput?.RoleName).toBe('new-role');
    expect(roleInput?.Description).toBe(S3_TABLE_INTEGRATION_ROLE_DESCRIPTION);
    expect(JSON.parse(roleInput?.AssumeRolePolicyDocument ?? '{}')).toMatchObject({
      Statement: [{ Principal: { Service: 'logs.amazonaws.com' }, Action: 'sts:AssumeRole' }],
    });
    const policy = iamMock.commandCalls(PutRolePolicyCommand)[0]?.args[0].input;
    expect(JSON.parse(policy?.PolicyDocument ?? '{}')).toMatchObject({
      Statement: [{ Effect: 'Allow', Action: ['logs:integrateWithS3Table'], Resource: '*' }],
    });
    expect(
      observabilityAdminMock.commandCalls(CreateS3TableIntegrationCommand)[0]?.args[0].input,
    ).toEqual({ RoleArn: ROLE_ARN, Encryption: { SseAlgorithm: 'AES256' } });
  });

  it('should refuse a second integration before it makes a role', async () => {
    // Arrange
    observabilityAdminMock
      .on(ListS3TableIntegrationsCommand)
      .resolves({ IntegrationSummaries: [{ Arn: INTEGRATION_ARN, Status: 'ACTIVE' }] });

    // Act
    const creation = createService().createIntegration({
      role: { newRoleName: 'new-role' },
      encryption: S3_MANAGED,
    });

    // Assert
    await expect(creation).rejects.toMatchObject({
      name: 'ConflictException',
      $metadata: { httpStatusCode: 409 },
    });
    expect(iamMock.calls()).toHaveLength(0);
    expect(observabilityAdminMock.commandCalls(CreateS3TableIntegrationCommand)).toHaveLength(0);
  });

  it('should delete the new role again when the create fails', async () => {
    // Arrange
    observabilityAdminMock
      .on(ListS3TableIntegrationsCommand)
      .resolves({ IntegrationSummaries: [] });
    observabilityAdminMock
      .on(CreateS3TableIntegrationCommand)
      .rejects(
        Object.assign(new Error('Encryption is not valid'), { name: 'ValidationException' }),
      );
    iamMock.on(CreateRoleCommand).resolves({
      Role: {
        RoleName: 'new-role',
        Arn: ROLE_ARN,
        Path: '/',
        RoleId: 'id',
        CreateDate: new Date(),
      },
    });
    iamMock.on(PutRolePolicyCommand).resolves({});
    iamMock.on(GetRoleCommand).resolves({
      Role: {
        RoleName: 'new-role',
        Arn: ROLE_ARN,
        Path: '/',
        RoleId: 'id',
        CreateDate: new Date(),
        Description: S3_TABLE_INTEGRATION_ROLE_DESCRIPTION,
      },
    });
    iamMock
      .on(ListRolePoliciesCommand)
      .resolves({ PolicyNames: ['PlaygroundS3TableIntegrationPolicy'] });

    // Act
    const creation = createService().createIntegration({
      role: { newRoleName: 'new-role' },
      encryption: S3_MANAGED,
    });

    // Assert
    await expect(creation).rejects.toThrow('Encryption is not valid');
    expect(iamMock.commandCalls(DeleteRolePolicyCommand)).toHaveLength(1);
    expect(iamMock.commandCalls(DeleteRoleCommand)[0]?.args[0].input).toEqual({
      RoleName: 'new-role',
    });
  });

  it('should report a taken role name as a problem with the role', async () => {
    // Arrange
    observabilityAdminMock
      .on(ListS3TableIntegrationsCommand)
      .resolves({ IntegrationSummaries: [] });
    iamMock
      .on(CreateRoleCommand)
      .rejects(Object.assign(new Error('Role exists'), { name: 'EntityAlreadyExistsException' }));

    // Act
    const creation = createService().createIntegration({
      role: { newRoleName: 'taken-role' },
      encryption: S3_MANAGED,
    });

    // Assert: a 400, so the form puts it on the role field and not on the one-integration limit
    const error: unknown = await creation.catch((caught: unknown) => caught);
    expect(toApiError(error)).toEqual({
      status: 400,
      code: 'RoleNameTakenException',
      message:
        'A role named taken-role already exists. Choose it as an existing role or enter another name.',
    });
    expect(iamMock.commandCalls(DeleteRoleCommand)).toHaveLength(0);
    expect(observabilityAdminMock.commandCalls(CreateS3TableIntegrationCommand)).toHaveLength(0);
  });

  it('should delete an integration by its ARN', async () => {
    // Arrange
    observabilityAdminMock.on(DeleteS3TableIntegrationCommand).resolves({});

    // Act
    await createService().deleteIntegration(INTEGRATION_ARN);

    // Assert
    expect(
      observabilityAdminMock.commandCalls(DeleteS3TableIntegrationCommand)[0]?.args[0].input,
    ).toEqual({ Arn: INTEGRATION_ARN });
  });
});

describe('createS3TableIntegrationRoutes', () => {
  function createApp() {
    const service = {
      listIntegrations: vi.fn().mockResolvedValue([]),
      getIntegration: vi.fn().mockResolvedValue({ arn: INTEGRATION_ARN }),
      createIntegration: vi.fn().mockResolvedValue({ arn: INTEGRATION_ARN }),
      deleteIntegration: vi.fn().mockResolvedValue(undefined),
    };
    const routes = createS3TableIntegrationRoutes(service as unknown as S3TableIntegrationsService);
    return { service, routes };
  }

  function post(routes: ReturnType<typeof createS3TableIntegrationRoutes>, body: unknown) {
    return routes.request('/telemetry/s3-table-integrations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  it('should create an integration with a KMS key and answer 201', async () => {
    // Arrange
    const { service, routes } = createApp();
    const body = {
      role: { newRoleName: 'new-role' },
      encryption: { algorithm: 'aws:kms', kmsKeyArn: KMS_KEY_ARN },
    };

    // Act
    const response = await post(routes, body);

    // Assert
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ integration: { arn: INTEGRATION_ARN } });
    expect(service.createIntegration).toHaveBeenCalledWith(body);
  });

  it.each([
    ['S3 managed keys with a KMS key', { algorithm: 'AES256', kmsKeyArn: KMS_KEY_ARN }],
    ['a KMS key that is not a key ARN', { algorithm: 'aws:kms', kmsKeyArn: 'alias/logs' }],
    ['KMS encryption without a key', { algorithm: 'aws:kms', kmsKeyArn: '' }],
    ['an unknown algorithm', { algorithm: 'DES', kmsKeyArn: null }],
  ])('should refuse %s', async (_case, encryption) => {
    // Arrange
    const { service, routes } = createApp();

    // Act
    const response = await post(routes, { role: { roleArn: ROLE_ARN }, encryption });

    // Assert
    expect(response.status).toBe(400);
    expect(service.createIntegration).not.toHaveBeenCalled();
  });

  it('should refuse a role that is not an IAM role ARN', async () => {
    // Arrange
    const { service, routes } = createApp();

    // Act
    const response = await post(routes, { role: { roleArn: 'my-role' }, encryption: S3_MANAGED });

    // Assert
    expect(response.status).toBe(400);
    expect(service.createIntegration).not.toHaveBeenCalled();
  });

  it('should read and delete an integration by its encoded ARN', async () => {
    // Arrange
    const { service, routes } = createApp();
    const path = `/telemetry/s3-table-integrations/${encodeURIComponent(INTEGRATION_ARN)}`;

    // Act
    const read = await routes.request(path);
    const deleted = await routes.request(path, { method: 'DELETE' });

    // Assert
    expect(read.status).toBe(200);
    expect(service.getIntegration).toHaveBeenCalledWith(INTEGRATION_ARN);
    expect(deleted.status).toBe(204);
    expect(service.deleteIntegration).toHaveBeenCalledWith(INTEGRATION_ARN);
  });
});
