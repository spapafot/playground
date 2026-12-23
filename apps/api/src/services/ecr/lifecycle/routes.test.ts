import {
  DeleteLifecyclePolicyCommand,
  ECRClient,
  GetLifecyclePolicyCommand,
  GetLifecyclePolicyPreviewCommand,
  PutLifecyclePolicyCommand,
  StartLifecyclePolicyPreviewCommand,
} from '@aws-sdk/client-ecr';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createLifecycleService } from './lifecycle-service.js';
import { createLifecycleRoutes } from './routes.js';

const REPOSITORY = 'team/app';
const POLICY_PATH = `/repositories/${encodeURIComponent(REPOSITORY)}/lifecycle-policy`;
const POLICY = JSON.stringify({ rules: [{ rulePriority: 1 }] });
const DIGEST = `sha256:${'a'.repeat(64)}`;

const ecrMock = mockClient(ECRClient);
const routes = createLifecycleRoutes(
  createLifecycleService(() => new ECRClient({ region: 'us-east-1' })),
);

function sdkError(name: string): Error {
  return Object.assign(new Error(name), { name });
}

function put(body: unknown) {
  return routes.request(POLICY_PATH, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

beforeEach(() => ecrMock.reset());

describe('ECR lifecycle policy routes', () => {
  it('should read the policy, and null for a repository without one', async () => {
    // Arrange
    ecrMock
      .on(GetLifecyclePolicyCommand)
      .resolvesOnce({ lifecyclePolicyText: POLICY })
      .rejectsOnce(sdkError('LifecyclePolicyNotFoundException'));

    // Act
    const stored = await (await routes.request(POLICY_PATH)).json();
    const missing = await (await routes.request(POLICY_PATH)).json();

    // Assert
    expect(stored).toEqual({ policy: POLICY });
    expect(missing).toEqual({ policy: null });
    expect(ecrMock.commandCalls(GetLifecyclePolicyCommand)[0]?.args[0].input).toEqual({
      repositoryName: REPOSITORY,
    });
  });

  it('should pad a short policy to the length that ECR accepts', async () => {
    // Arrange
    ecrMock.on(PutLifecyclePolicyCommand).resolves({});

    // Act
    const response = await put({ policy: POLICY });

    // Assert
    expect(response.status).toBe(204);
    const text =
      ecrMock.commandCalls(PutLifecyclePolicyCommand)[0]?.args[0].input.lifecyclePolicyText;
    expect(text).toHaveLength(100);
    expect(JSON.parse(text ?? '')).toEqual(JSON.parse(POLICY));
  });

  it.each(['', '[]', '{', `{"a":"${'x'.repeat(30720)}"}`])(
    'should refuse a policy that is not a JSON object of the right size',
    async (policy) => {
      // Act
      const response = await put({ policy });

      // Assert
      expect(response.status).toBe(400);
      expect(ecrMock.calls()).toHaveLength(0);
    },
  );

  it('should delete the policy', async () => {
    // Arrange
    ecrMock.on(DeleteLifecyclePolicyCommand).resolves({});

    // Act
    const response = await routes.request(POLICY_PATH, { method: 'DELETE' });

    // Assert
    expect(response.status).toBe(204);
    expect(ecrMock.commandCalls(DeleteLifecyclePolicyCommand)).toHaveLength(1);
  });

  it('should start a preview and read every page of its result', async () => {
    // Arrange
    const pushedAt = new Date('2026-12-01T10:00:00.000Z');
    ecrMock.on(StartLifecyclePolicyPreviewCommand).resolves({ status: 'IN_PROGRESS' });
    ecrMock
      .on(GetLifecyclePolicyPreviewCommand, { nextToken: undefined })
      .resolves({
        status: 'COMPLETE',
        nextToken: 'next',
        previewResults: [
          {
            imageDigest: DIGEST,
            imageTags: ['v1'],
            imagePushedAt: pushedAt,
            action: { type: 'EXPIRE' },
            appliedRulePriority: 1,
          },
        ],
      })
      .on(GetLifecyclePolicyPreviewCommand, { nextToken: 'next' })
      .resolves({ status: 'COMPLETE', previewResults: [{ imageDigest: DIGEST }] });

    // Act
    const started = await routes.request(`${POLICY_PATH}/preview`, { method: 'POST' });
    const preview = await (await routes.request(`${POLICY_PATH}/preview`)).json();

    // Assert
    expect(started.status).toBe(204);
    expect(preview).toEqual({
      preview: {
        status: 'COMPLETE',
        images: [
          {
            digest: DIGEST,
            tags: ['v1'],
            pushedAt: pushedAt.toISOString(),
            action: 'EXPIRE',
            rulePriority: 1,
          },
          { digest: DIGEST, tags: [], pushedAt: null, action: '', rulePriority: null },
        ],
      },
    });
  });

  it('should answer null when no preview was started', async () => {
    // Arrange
    ecrMock
      .on(GetLifecyclePolicyPreviewCommand)
      .rejects(sdkError('LifecyclePolicyPreviewNotFoundException'));

    // Act
    const response = await routes.request(`${POLICY_PATH}/preview`);

    // Assert
    expect(await response.json()).toEqual({ preview: null });
  });
});
