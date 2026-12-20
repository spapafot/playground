import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { Analyzer, ArchiveRule, Finding } from './access-analyzer-service.js';

const app = liveApp();
const EXTERNAL_ACCOUNT = '111122223333';
const analyzerName = uniqueName('lc-iam-aa');
const roleName = uniqueName('lc-iam-aa-role');
const analyzerPath = `/access-analyzer/analyzers/${analyzerName}`;

function send(path: string, method = 'GET', body?: unknown) {
  return app.request(`/api/iam${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function readJson<Body>(response: Response): Promise<Body> {
  return (await response.json()) as Body;
}

async function findingsOf(status?: string): Promise<Finding[]> {
  const query = status ? `?status=${status}` : '';
  const response = await send(`${analyzerPath}/findings${query}`);
  expect(response.status).toBe(200);
  return (await readJson<{ findings: Finding[] }>(response)).findings.filter((finding) =>
    finding.resource.endsWith(`:role/${roleName}`),
  );
}

describeLive('IAM Access Analyzer (live emulator)', () => {
  afterAll(async () => {
    await send(`/roles/${roleName}`, 'DELETE');
    await send(analyzerPath, 'DELETE');
  });

  it('should find, archive and resolve external access to a role', async () => {
    // Arrange
    const trustPolicy = JSON.stringify({
      Version: '2012-10-17',
      Statement: [
        {
          Effect: 'Allow',
          Principal: { AWS: `arn:aws:iam::${EXTERNAL_ACCOUNT}:root` },
          Action: 'sts:AssumeRole',
        },
      ],
    });
    expect((await send('/roles', 'POST', { roleName, trustPolicy })).status).toBe(201);
    const created = await send('/access-analyzer/analyzers', 'POST', {
      name: analyzerName,
      type: 'ACCOUNT',
      tags: { team: 'security' },
    });
    expect(created.status).toBe(201);
    expect((await readJson<{ analyzer: Analyzer }>(created)).analyzer).toMatchObject({
      name: analyzerName,
      type: 'ACCOUNT',
      tags: { team: 'security' },
    });

    // Act
    const [active] = await findingsOf('ACTIVE');
    const rule = await send(`${analyzerPath}/archive-rules`, 'POST', {
      ruleName: 'trusted',
      criteria: [{ key: 'principal.AWS', operator: 'eq', values: [EXTERNAL_ACCOUNT] }],
      archiveActiveFindings: true,
    });
    const archived = await findingsOf('ARCHIVED');
    await send(`/roles/${roleName}`, 'DELETE');
    const rescanned = await send(`${analyzerPath}/findings/${active?.id ?? ''}/rescan`, 'POST');

    // Assert
    expect(active).toMatchObject({
      resourceType: 'AWS::IAM::Role',
      principal: { AWS: EXTERNAL_ACCOUNT },
      actions: ['sts:AssumeRole'],
      isPublic: false,
    });
    expect(rule.status).toBe(201);
    expect((await readJson<{ archiveRule: ArchiveRule }>(rule)).archiveRule.criteria).toEqual([
      { key: 'principal.AWS', operator: 'eq', values: [EXTERNAL_ACCOUNT] },
    ]);
    expect(archived.map((finding) => finding.id)).toEqual([active?.id]);
    expect(rescanned.status).toBe(204);
    expect((await findingsOf('RESOLVED')).map((finding) => finding.id)).toEqual([active?.id]);
  });

  it('should answer 404 for an analyzer that does not exist', async () => {
    // Act
    const response = await send(`/access-analyzer/analyzers/${uniqueName('lc-iam-missing')}`);

    // Assert
    expect(response.status).toBe(404);
  });
});
