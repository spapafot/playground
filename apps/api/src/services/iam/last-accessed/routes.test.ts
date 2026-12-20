import {
  GenerateServiceLastAccessedDetailsCommand,
  GetServiceLastAccessedDetailsCommand,
  IAMClient,
  ListPoliciesGrantingServiceAccessCommand,
} from '@aws-sdk/client-iam';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestIamContext, withApiErrors } from '../iam-test-context.js';
import { getLastAccessed, JOB_POLL_ATTEMPTS } from './last-accessed-service.js';
import { createLastAccessedRoutes } from './routes.js';

const iamMock = mockClient(IAMClient);
const USER_ARN = 'arn:aws:iam::000000000000:user/developer';
const POLICY_ARN = 'arn:aws:iam::aws:policy/AmazonSQSReadOnlyAccess';
const COMPLETED = new Date('2026-12-20T07:00:00Z');
const ACCESSED = new Date('2026-12-19T12:00:00Z');
const JOB_ID = 'job-1';
const NO_DELAY_MS = 0;

const SQS_SERVICE = {
  ServiceName: 'Amazon Simple Queue Service',
  ServiceNamespace: 'sqs',
  TotalAuthenticatedEntities: 0,
};
const SNS_SERVICE = {
  ServiceName: 'Amazon Simple Notification Service',
  ServiceNamespace: 'sns',
  LastAuthenticated: ACCESSED,
  LastAuthenticatedEntity: USER_ARN,
  LastAuthenticatedRegion: 'us-east-1',
};

function mockCompletedJob() {
  iamMock.on(GenerateServiceLastAccessedDetailsCommand).resolves({ JobId: JOB_ID });
  iamMock.on(GetServiceLastAccessedDetailsCommand).resolves({
    JobStatus: 'COMPLETED',
    JobCreationDate: COMPLETED,
    JobCompletionDate: COMPLETED,
    ServicesLastAccessed: [SQS_SERVICE, SNS_SERVICE],
  });
}

beforeEach(() => {
  iamMock.reset();
});

describe('last accessed routes', () => {
  it("should list a user's services with the policies that grant them", async () => {
    // Arrange
    mockCompletedJob();
    iamMock.on(ListPoliciesGrantingServiceAccessCommand).resolves({
      PoliciesGrantingServiceAccess: [
        {
          ServiceNamespace: 'sqs',
          Policies: [
            { PolicyName: 'AmazonSQSReadOnlyAccess', PolicyType: 'MANAGED', PolicyArn: POLICY_ARN },
          ],
        },
        {
          ServiceNamespace: 'sns',
          Policies: [{ PolicyName: 'publish', PolicyType: 'INLINE', EntityType: 'USER' }],
        },
      ],
    });

    // Act
    const response = await callRoute(
      withApiErrors(createLastAccessedRoutes(createTestIamContext())),
      `/last-accessed?arn=${encodeURIComponent(USER_ARN)}`,
    );

    // Assert
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      lastAccessed: {
        completedAt: COMPLETED.toISOString(),
        services: [
          {
            serviceName: 'Amazon Simple Queue Service',
            namespace: 'sqs',
            lastAuthenticated: null,
            lastAuthenticatedEntity: null,
            lastAuthenticatedRegion: null,
            grantingPolicies: [
              { name: 'AmazonSQSReadOnlyAccess', arn: POLICY_ARN, type: 'MANAGED' },
            ],
          },
          {
            serviceName: 'Amazon Simple Notification Service',
            namespace: 'sns',
            lastAuthenticated: ACCESSED.toISOString(),
            lastAuthenticatedEntity: USER_ARN,
            lastAuthenticatedRegion: 'us-east-1',
            grantingPolicies: [{ name: 'publish', arn: null, type: 'INLINE' }],
          },
        ],
      },
    });
    expect(
      iamMock.commandCalls(ListPoliciesGrantingServiceAccessCommand)[0]?.args[0].input,
    ).toMatchObject({ Arn: USER_ARN, ServiceNamespaces: ['sqs', 'sns'] });
  });

  it('should not look up granting policies for a policy', async () => {
    // Arrange
    mockCompletedJob();

    // Act
    const report = await getLastAccessed(createTestIamContext(), POLICY_ARN, NO_DELAY_MS);

    // Assert
    expect(report.services.map((service) => service.grantingPolicies)).toEqual([[], []]);
    expect(iamMock.commandCalls(ListPoliciesGrantingServiceAccessCommand)).toHaveLength(0);
  });

  it('should wait for the job and give up with a conflict after the last attempt', async () => {
    // Arrange
    iamMock.on(GenerateServiceLastAccessedDetailsCommand).resolves({ JobId: JOB_ID });
    iamMock
      .on(GetServiceLastAccessedDetailsCommand)
      .resolves({ JobStatus: 'IN_PROGRESS', ServicesLastAccessed: [] });

    // Act
    const result = getLastAccessed(createTestIamContext(), USER_ARN, NO_DELAY_MS);

    // Assert
    await expect(result).rejects.toMatchObject({ $metadata: { httpStatusCode: 409 } });
    expect(iamMock.commandCalls(GetServiceLastAccessedDetailsCommand)).toHaveLength(
      JOB_POLL_ATTEMPTS,
    );
  });

  it('should refuse an ARN that is not an IAM identity or policy', async () => {
    // Act
    const response = await callRoute(
      withApiErrors(createLastAccessedRoutes(createTestIamContext())),
      '/last-accessed?arn=arn%3Aaws%3As3%3A%3A%3Abucket',
    );

    // Assert
    expect(response.status).toBe(400);
    expect(iamMock.calls()).toHaveLength(0);
  });
});
