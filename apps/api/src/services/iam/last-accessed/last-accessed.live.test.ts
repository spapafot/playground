import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { LastAccessedReport } from './last-accessed-service.js';

const app = liveApp();
const ACCOUNT_ARN = 'arn:aws:iam::000000000000';
const SQS_READ_ONLY_ARN = 'arn:aws:iam::aws:policy/AmazonSQSReadOnlyAccess';
/** A job takes a few seconds in the emulator. */
const LAST_ACCESSED_TIMEOUT_MS = 30_000;
const createdUsers: string[] = [];

function send(path: string, method = 'GET', body?: unknown) {
  return app.request(`/api/iam${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function getLastAccessed(arn: string): Promise<LastAccessedReport> {
  const response = await send(`/last-accessed?arn=${encodeURIComponent(arn)}`);
  expect(response.status).toBe(200);
  return ((await response.json()) as { lastAccessed: LastAccessedReport }).lastAccessed;
}

describeLive('IAM last accessed (live emulator)', () => {
  afterAll(async () => {
    for (const userName of createdUsers) await send(`/users/${userName}`, 'DELETE');
  });

  it(
    "should list a user's allowed services, never accessed, with the granting policies",
    async () => {
      // Arrange
      const userName = uniqueName('lc-iam-la');
      const created = await send('/users', 'POST', {
        userName,
        policyArns: [SQS_READ_ONLY_ARN],
      });
      expect(created.status).toBe(201);
      createdUsers.push(userName);

      // Act
      const report = await getLastAccessed(`${ACCOUNT_ARN}:user/${userName}`);

      // Assert
      expect(report.services).toEqual([
        {
          serviceName: 'Amazon Simple Queue Service',
          namespace: 'sqs',
          lastAuthenticated: null,
          lastAuthenticatedEntity: null,
          lastAuthenticatedRegion: null,
          grantingPolicies: [
            { name: 'AmazonSQSReadOnlyAccess', arn: SQS_READ_ONLY_ARN, type: 'MANAGED' },
          ],
        },
      ]);
    },
    LAST_ACCESSED_TIMEOUT_MS,
  );

  it(
    'should answer 404 for a user that does not exist',
    async () => {
      // Act
      const response = await send(
        `/last-accessed?arn=${encodeURIComponent(`${ACCOUNT_ARN}:user/${uniqueName('lc-iam-missing')}`)}`,
      );

      // Assert
      expect(response.status).toBe(404);
    },
    LAST_ACCESSED_TIMEOUT_MS,
  );
});
