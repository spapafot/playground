import http from 'node:http';
import {
  CreateBucketCommand,
  DeleteBucketCommand,
  DeleteObjectCommand,
  PutObjectCommand,
} from '@aws-sdk/client-s3';
import { expect } from 'vitest';
import { loadConfig } from '../../config.js';
import { ClientFactory } from '../../emulator/client-factory.js';
import { EmulatorConnection } from '../../emulator/connection.js';
import { liveApp, uniqueName } from '../../test/live-emulator.js';
import type { BehaviorSettings } from './behaviors/behavior-settings.js';
import type { DistributionDetailDto } from './distributions/distribution-mappers.js';
import type { OriginSettings } from './origins/origin-settings.js';
import type { PolicyOptions } from './policies/policies-service.js';

export const LIVE_PREFIX = 'pg-cf-live';
export const LIVE_TIMEOUT_MS = 60_000;
const DEPLOY_TIMEOUT_MS = 20_000;
const POLL_INTERVAL_MS = 300;

const app = liveApp();
export const liveClients = new ClientFactory(loadConfig(), new EmulatorConnection(loadConfig()));

export async function send(method: string, path: string, body?: unknown) {
  const response = await app.request(`/api/cloudfront${path}`, {
    method,
    ...(body !== undefined && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : undefined };
}

export async function expectOk(method: string, path: string, body?: unknown) {
  const response = await send(method, path, body);
  expect(response.status, JSON.stringify(response.body)).toBeLessThan(300);
  return response.body;
}

export async function getDistribution(id: string): Promise<DistributionDetailDto> {
  return (await expectOk('GET', `/distributions/${id}`)).distribution;
}

export async function waitFor<Result>(what: string, read: () => Promise<Result | undefined>) {
  const deadline = Date.now() + DEPLOY_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const result = await read();
    if (result !== undefined) return result;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  throw new Error(`Timed out while waiting for ${what}`);
}

/** The state of the page and the one of the edge aren't changed in the same moment. */
export function waitUntilDeployed(id: string): Promise<DistributionDetailDto> {
  return waitFor('the distribution to be deployed', async () => {
    const distribution = await getDistribution(id);
    return distribution.status === 'Deployed' ? distribution : undefined;
  });
}

export interface EdgeAnswer {
  status: number;
  body: string;
  cache: string;
  headers: http.IncomingHttpHeaders;
}

/** A request of a viewer to the address of a distribution. */
export function ask(
  domainName: string,
  path: string,
  headers: http.OutgoingHttpHeaders = {},
): Promise<EdgeAnswer> {
  return new Promise((resolve, reject) => {
    http
      .get(`http://${domainName}${path}`, { headers }, (response) => {
        let body = '';
        response.setEncoding('utf8');
        response.on('data', (chunk: string) => (body += chunk));
        response.on('end', () =>
          resolve({
            status: response.statusCode ?? 0,
            body,
            cache: String(response.headers['x-cache'] ?? ''),
            headers: response.headers,
          }),
        );
      })
      .on('error', reject);
  });
}

export function waitForAnswer(domainName: string, path: string, status: number) {
  return waitFor(`${path} to answer ${status}`, async () => {
    const answer = await ask(domainName, path);
    return answer.status === status ? answer : undefined;
  });
}

export const bucketOrigin: OriginSettings = {
  id: 'bucket',
  kind: 's3',
  domainName: '',
  path: '',
  originAccessControlId: null,
  originAccessIdentity: null,
  customHeaders: [],
  shieldRegion: null,
  connectionAttempts: 3,
  connectionTimeout: 10,
  responseTimeout: 30,
  responseCompletionTimeout: null,
  protocolPolicy: null,
  httpPort: null,
  httpsPort: null,
  sslProtocols: [],
  keepAliveTimeout: null,
  ipAddressType: null,
  httpVersion: null,
};

export async function createInput(domainName: string, grantsOriginAccess: boolean) {
  const policies: PolicyOptions = await expectOk('GET', '/policy-options');
  const cachePolicyId = policies.cachePolicies.find(
    (policy) => policy.name === 'Managed-CachingOptimized',
  )?.id;
  const behavior: BehaviorSettings = {
    pathPattern: null,
    targetOriginId: bucketOrigin.id,
    isCompressed: true,
    viewerProtocolPolicy: 'allow-all',
    allowedMethods: ['GET', 'HEAD'],
    cachedMethods: ['GET', 'HEAD'],
    cachePolicyId: cachePolicyId ?? '',
    originRequestPolicyId: null,
    responseHeadersPolicyId: null,
    legacyCache: null,
    isSmoothStreaming: false,
    trustedKeyGroupIds: [],
    trustedSigners: [],
    viewerRequestFunction: null,
    viewerResponseFunction: null,
    originRequestFunction: null,
    originResponseFunction: null,
  };
  return {
    name: `${LIVE_PREFIX}-shop`,
    description: LIVE_PREFIX,
    tags: {},
    origin: { ...bucketOrigin, domainName },
    behavior,
    grantsOriginAccess,
    webAcl: { kind: 'none' },
  };
}

/** A bucket with a few objects, and the distributions that a test puts in front of it. */
export class LiveSite {
  readonly bucketName = uniqueName(LIVE_PREFIX);
  readonly domainName = `${this.bucketName}.s3.us-east-1.amazonaws.com`;
  readonly accessControlIds: string[] = [];
  private readonly distributionIds: string[] = [];

  constructor(private readonly objects: Readonly<Record<string, string>>) {}

  async setUp(): Promise<void> {
    const s3 = liveClients.s3();
    await s3.send(new CreateBucketCommand({ Bucket: this.bucketName }));
    for (const [Key, Body] of Object.entries(this.objects)) {
      await s3.send(
        new PutObjectCommand({ Bucket: this.bucketName, Key, Body, ContentType: 'text/plain' }),
      );
    }
  }

  async createDistribution(
    grantsOriginAccess = true,
    behavior: Partial<BehaviorSettings> = {},
  ): Promise<string> {
    const input = await createInput(this.domainName, grantsOriginAccess);
    const { distribution } = await expectOk('POST', '/distributions', {
      ...input,
      behavior: { ...input.behavior, ...behavior },
    });
    await this.track(distribution.id);
    return distribution.id;
  }

  /** Deletes a distribution that a test made itself, with the access control of its origin. */
  async track(distributionId: string): Promise<void> {
    this.distributionIds.push(distributionId);
    const { origins } = await getDistribution(distributionId);
    const accessControlId = origins[0]?.originAccessControlId;
    if (accessControlId) this.accessControlIds.push(accessControlId);
  }

  async deleteDistributions(): Promise<void> {
    for (const id of this.distributionIds.splice(0)) {
      if ((await send('GET', `/distributions/${id}`)).status !== 200) continue;
      await send('PUT', `/distributions/${id}/state`, { isEnabled: false });
      await send('DELETE', `/distributions/${id}`);
    }
    for (const id of this.accessControlIds.splice(0)) {
      await send('DELETE', `/origin-access-controls/${id}`);
    }
  }

  async tearDown(): Promise<void> {
    await this.deleteDistributions();
    const s3 = liveClients.s3();
    for (const Key of Object.keys(this.objects)) {
      await s3.send(new DeleteObjectCommand({ Bucket: this.bucketName, Key }));
    }
    await s3.send(new DeleteBucketCommand({ Bucket: this.bucketName }));
  }
}
