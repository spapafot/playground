import {
  GenerateCredentialReportCommand,
  GetCredentialReportCommand,
  IAMClient,
} from '@aws-sdk/client-iam';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestIamContext, iamError, withApiErrors } from '../iam-test-context.js';
import { getCredentialReport, REPORT_POLL_ATTEMPTS } from './credential-report-service.js';
import { createCredentialReportRoutes } from './routes.js';

const iamMock = mockClient(IAMClient);
const GENERATED = new Date('2026-12-19T09:00:00Z');
const CSV = 'user,arn\n<root_account>,arn:aws:iam::000000000000:root';
const NO_DELAY_MS = 0;

function notReady() {
  return iamError('CredentialReportNotReadyException', 404, 'Unknown');
}

beforeEach(() => {
  iamMock.reset();
});

describe('credential report', () => {
  it('should generate the report and answer its CSV', async () => {
    // Arrange
    iamMock.on(GenerateCredentialReportCommand).resolves({ State: 'COMPLETE' });
    iamMock.on(GetCredentialReportCommand).resolves({
      Content: new TextEncoder().encode(CSV),
      GeneratedTime: GENERATED,
    });

    // Act
    const response = await callRoute(
      withApiErrors(createCredentialReportRoutes(createTestIamContext())),
      '/credential-report',
      'POST',
    );

    // Assert
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      report: { generatedTime: GENERATED.toISOString(), content: CSV },
    });
    expect(iamMock.commandCalls(GenerateCredentialReportCommand)).toHaveLength(1);
  });

  it('should wait while the report is being generated', async () => {
    // Arrange
    iamMock.on(GenerateCredentialReportCommand).resolves({ State: 'STARTED' });
    iamMock
      .on(GetCredentialReportCommand)
      .rejectsOnce(notReady())
      .resolves({ Content: new TextEncoder().encode(CSV), GeneratedTime: GENERATED });

    // Act
    const report = await getCredentialReport(createTestIamContext(), NO_DELAY_MS);

    // Assert
    expect(report.content).toBe(CSV);
    expect(iamMock.commandCalls(GetCredentialReportCommand)).toHaveLength(2);
  });

  it('should answer a conflict when the report is not ready in time', async () => {
    // Arrange
    iamMock.on(GenerateCredentialReportCommand).resolves({ State: 'INPROGRESS' });
    iamMock.on(GetCredentialReportCommand).rejects(notReady());

    // Act
    const result = getCredentialReport(createTestIamContext(), NO_DELAY_MS);

    // Assert
    await expect(result).rejects.toMatchObject({
      name: 'CredentialReportNotReadyException',
      $metadata: { httpStatusCode: 409 },
    });
    expect(iamMock.commandCalls(GetCredentialReportCommand)).toHaveLength(REPORT_POLL_ATTEMPTS);
  });
});
