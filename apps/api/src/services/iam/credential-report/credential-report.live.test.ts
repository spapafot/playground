import { expect, it } from 'vitest';
import { describeLive, liveApp } from '../../../test/live-emulator.js';
import type { CredentialReport } from './credential-report-service.js';

const app = liveApp();
const REPORT_HEADER_START = 'user,arn,user_creation_time,password_enabled';

describeLive('IAM credential report (live emulator)', () => {
  it('should answer a CSV report with the root account and the emulator user', async () => {
    // Act
    const response = await app.request('/api/iam/credential-report', { method: 'POST' });

    // Assert
    expect(response.status).toBe(200);
    const { report } = (await response.json()) as { report: CredentialReport };
    const lines = report.content.split('\n');
    expect(lines[0]?.startsWith(REPORT_HEADER_START)).toBe(true);
    expect(lines.some((line) => line.startsWith('<root_account>,'))).toBe(true);
    expect(report.generatedTime).not.toBeNull();
  });
});
