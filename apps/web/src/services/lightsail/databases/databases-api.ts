import { request } from '../../../api/client';
import { resourceApiPath } from '../lightsail-api';
import type {
  CreateDatabaseInput,
  DatabaseEvent,
  DatabaseLogPage,
  DatabaseSnapshotSummary,
  DatabaseSummary,
  DeleteDatabaseOptions,
  MasterPassword,
  PasswordVersion,
  UpdateDatabaseInput,
} from './databases-types';

const databasePath = (name: string): string => resourceApiPath('databases', name);
const snapshotPath = (name: string): string => resourceApiPath('database-snapshots', name);

export const databasesApi = {
  listDatabases: async (): Promise<DatabaseSummary[]> =>
    (await request<{ databases: DatabaseSummary[] }>('/lightsail/databases')).databases,

  getDatabase: async (name: string): Promise<DatabaseSummary> =>
    (await request<{ database: DatabaseSummary }>(databasePath(name))).database,

  createDatabase: async (input: CreateDatabaseInput): Promise<DatabaseSummary> =>
    (
      await request<{ database: DatabaseSummary }>('/lightsail/databases', {
        method: 'POST',
        body: input,
      })
    ).database,

  updateDatabase: async (name: string, changes: UpdateDatabaseInput): Promise<void> => {
    await request<void>(databasePath(name), { method: 'PATCH', body: changes });
  },

  deleteDatabase: async (name: string, options: DeleteDatabaseOptions): Promise<void> => {
    await request<void>(databasePath(name), { method: 'DELETE', body: options });
  },

  startDatabase: async (name: string): Promise<void> => {
    await request<void>(`${databasePath(name)}/start`, { method: 'POST' });
  },

  stopDatabase: async (name: string): Promise<void> => {
    await request<void>(`${databasePath(name)}/stop`, { method: 'POST' });
  },

  rebootDatabase: async (name: string): Promise<void> => {
    await request<void>(`${databasePath(name)}/reboot`, { method: 'POST' });
  },

  getMasterPassword: async (name: string, version: PasswordVersion): Promise<MasterPassword> =>
    (
      await request<{ password: MasterPassword }>(
        `${databasePath(name)}/password?version=${version}`,
      )
    ).password,

  listEvents: async (name: string): Promise<DatabaseEvent[]> =>
    (await request<{ events: DatabaseEvent[] }>(`${databasePath(name)}/events`)).events,

  listLogStreams: async (name: string): Promise<string[]> =>
    (await request<{ logStreams: string[] }>(`${databasePath(name)}/log-streams`)).logStreams,

  getLogEvents: async (
    name: string,
    streamName: string,
    token?: string,
  ): Promise<DatabaseLogPage> => {
    const query = new URLSearchParams({ stream: streamName });
    if (token) query.set('token', token);
    return request<DatabaseLogPage>(`${databasePath(name)}/log-events?${query.toString()}`);
  },

  listSnapshots: async (): Promise<DatabaseSnapshotSummary[]> =>
    (await request<{ snapshots: DatabaseSnapshotSummary[] }>('/lightsail/database-snapshots'))
      .snapshots,

  getSnapshot: async (name: string): Promise<DatabaseSnapshotSummary> =>
    (await request<{ snapshot: DatabaseSnapshotSummary }>(snapshotPath(name))).snapshot,

  createSnapshot: async (
    databaseName: string,
    snapshotName: string,
  ): Promise<DatabaseSnapshotSummary> =>
    (
      await request<{ snapshot: DatabaseSnapshotSummary }>(
        `${databasePath(databaseName)}/snapshots`,
        { method: 'POST', body: { snapshotName } },
      )
    ).snapshot,

  deleteSnapshot: async (name: string): Promise<void> => {
    await request<void>(snapshotPath(name), { method: 'DELETE' });
  },
};
