import { IAMClient, ListRolesCommand } from '@aws-sdk/client-iam';
import { describe, expect, it } from 'vitest';

describe('SDK clients in unit tests', () => {
  it('should not reach AWS when a test lacks a mock', async () => {
    // Checked first, so that this test itself never calls AWS
    expect(process.env.AWS_ENDPOINT_URL).toBe('http://127.0.0.1:1');

    const request = new IAMClient({ maxAttempts: 1 }).send(new ListRolesCommand({}));

    await expect(request).rejects.toMatchObject({ code: 'ECONNREFUSED' });
  });

  it('should not find the keys of a real account', async () => {
    const { accessKeyId } = await new IAMClient({}).config.credentials();

    // Compared here, so that a failure doesn't print a real key
    expect(accessKeyId === 'test').toBe(true);
  });
});
