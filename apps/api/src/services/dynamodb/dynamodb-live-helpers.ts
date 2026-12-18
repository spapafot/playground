import { expect } from 'vitest';
import { liveApp } from '../../test/live-emulator.js';
import type { TableDetail } from './tables/table-mappers.js';

const POLL_INTERVAL_MS = 500;
const DEFAULT_TIMEOUT_MS = 30_000;
const HTTP_NO_CONTENT = 204;

export interface LiveResponse<Body> {
  status: number;
  body: Body;
}

/** Calls /api/dynamodb<path> on an app wired to the emulator; a 204 answers with a null body. */
export async function sendDynamodb<Body = Record<string, unknown>>(
  path: string,
  method = 'GET',
  body?: unknown,
): Promise<LiveResponse<Body>> {
  const response = await liveApp().request(`/api/dynamodb${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const responseBody = response.status === HTTP_NO_CONTENT ? null : await response.json();
  return { status: response.status, body: responseBody as Body };
}

export async function getTable(name: string): Promise<TableDetail> {
  const response = await sendDynamodb<{ table: TableDetail }>(`/tables/${name}`);
  expect(response.status).toBe(200);
  return response.body.table;
}

/** Polls until a check passes, e.g. a table is ACTIVE again after an update. */
export async function waitFor<Value>(
  read: () => Promise<Value>,
  isDone: (value: Value) => boolean,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<Value> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await read();
    if (isDone(value)) return value;
    if (Date.now() > deadline) throw new Error(`Timed out: ${JSON.stringify(value)}`);
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

/** Local indexes have no status of their own, so null counts as ready. */
const isIndexReady = (index: { status: string | null }) =>
  index.status === null || index.status === 'ACTIVE';

/** Waits until the table and all its indexes are ACTIVE. */
export function waitForTableActive(name: string): Promise<TableDetail> {
  return waitFor(
    () => getTable(name),
    (table) =>
      table.status === 'ACTIVE' &&
      table.indexes.every(isIndexReady) &&
      table.vectorIndexes.every(isIndexReady),
  );
}

export async function createTable(body: Record<string, unknown>): Promise<TableDetail> {
  const response = await sendDynamodb('/tables', 'POST', body);
  expect(response.status, JSON.stringify(response.body)).toBe(201);
  return waitForTableActive(String(body.name));
}

/** Deletes tables a test made; one that is gone already is not an error. */
export async function dropTables(names: string[]): Promise<void> {
  for (const name of names) {
    const found = await sendDynamodb<{ table: TableDetail }>(`/tables/${name}`);
    if (found.status !== 200) continue;
    // A failed test can leave deletion protection on, which would block the clean-up
    if (found.body.table.deletionProtection) {
      await sendDynamodb(`/tables/${name}`, 'PATCH', { deletionProtection: false });
    }
    await waitForTableActive(name).catch(() => undefined);
    await sendDynamodb(`/tables/${name}`, 'DELETE');
  }
}
