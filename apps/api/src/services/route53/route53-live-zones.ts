import { expect } from 'vitest';
import { liveApp, uniqueName } from '../../test/live-emulator.js';
import type { HostedZoneDetail } from './hosted-zones/hosted-zones-service.js';
import type { RecordDto, RecordInput } from './records/record-types.js';
import type { TestAnswerDto } from './records/records-service.js';

const app = liveApp();
export const TIMEOUT_MS = 60_000;
export const NO_CONTENT = 204;
export const CREATED = 201;

export async function send(method: string, path: string, body?: unknown): Promise<Response> {
  return app.request(`/api/route53${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export async function read<Body>(path: string): Promise<Body> {
  const response = await send('GET', path);
  const body = (await response.json()) as Body;
  expect(response.status, JSON.stringify(body)).toBe(200);
  return body;
}

export async function errorOf(response: Response): Promise<{ code: string; message: string }> {
  return ((await response.json()) as { error: { code: string; message: string } }).error;
}

const createdZoneIds: string[] = [];

export async function createZone(change: object = {}): Promise<HostedZoneDetail> {
  const response = await send('POST', '/hosted-zones', {
    name: `${uniqueName('r53-live')}.test`,
    isPrivate: false,
    ...change,
  });
  const body = (await response.json()) as { hostedZone: HostedZoneDetail };
  expect(response.status, JSON.stringify(body)).toBe(CREATED);
  createdZoneIds.push(body.hostedZone.id);
  return body.hostedZone;
}

export async function listRecords(zone: HostedZoneDetail): Promise<RecordDto[]> {
  return (await read<{ records: RecordDto[] }>(`/hosted-zones/${zone.id}/records`)).records;
}

export function record(change: Partial<RecordInput>): RecordInput {
  return {
    name: '',
    type: 'A',
    setIdentifier: null,
    ttl: 60,
    values: ['203.0.113.1'],
    alias: null,
    routing: { policy: 'simple' },
    healthCheckId: null,
    ...change,
  };
}

export async function createRecords(zone: HostedZoneDetail, records: RecordInput[]): Promise<void> {
  const response = await send('POST', `/hosted-zones/${zone.id}/records`, { records });
  expect(response.status, JSON.stringify(await response.json())).toBe(CREATED);
}

export async function ask(
  zone: HostedZoneDetail,
  recordName: string,
  options: Record<string, string> = {},
): Promise<TestAnswerDto> {
  const query = new URLSearchParams({ recordName, recordType: 'A', ...options });
  const path = `/hosted-zones/${zone.id}/test-record?${query.toString()}`;
  return (await read<{ answer: TestAnswerDto }>(path)).answer;
}

async function deleteZone(zoneId: string): Promise<void> {
  const { hostedZone } = await read<{ hostedZone: HostedZoneDetail }>(`/hosted-zones/${zoneId}`);
  const protectionsPath = `/hosted-zones/${zoneId}/record-protections`;
  const { protections } = await read<{ protections: unknown[] }>(protectionsPath);
  if (protections.length > 0) await send('POST', `${protectionsPath}/delete`, { protections });
  const isOfZone = ({ name, type }: RecordDto) =>
    name === hostedZone.name && (type === 'NS' || type === 'SOA');
  const others = (await listRecords(hostedZone)).filter((entry) => !isOfZone(entry));
  if (others.length > 0) {
    await send('POST', `/hosted-zones/${zoneId}/records/delete`, { records: others });
  }
  const response = await send('DELETE', `/hosted-zones/${zoneId}`);
  expect(response.status, await response.text()).toBe(NO_CONTENT);
}

/** For afterAll: deletes the zones that createZone made in this test file. */
export async function deleteCreatedZones(): Promise<void> {
  for (const zoneId of createdZoneIds.splice(0)) await deleteZone(zoneId).catch(() => undefined);
}
