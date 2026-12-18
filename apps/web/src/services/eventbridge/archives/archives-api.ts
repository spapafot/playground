import { request } from '../../../api/client';
import type {
  ArchiveDetail,
  ArchiveSettingsInput,
  ArchiveSummary,
  CreateArchiveInput,
  ReplayDetail,
  ReplaySummary,
  StartReplayInput,
} from './archive-types';

const ARCHIVES_PATH = '/eventbridge/archives';
const REPLAYS_PATH = '/eventbridge/replays';

function archivePath(name: string): string {
  return `${ARCHIVES_PATH}/${encodeURIComponent(name)}`;
}

function replayPath(name: string): string {
  return `${REPLAYS_PATH}/${encodeURIComponent(name)}`;
}

export const archivesApi = {
  listArchives: async (): Promise<ArchiveSummary[]> =>
    (await request<{ archives: ArchiveSummary[] }>(ARCHIVES_PATH)).archives,

  getArchive: async (name: string): Promise<ArchiveDetail> =>
    (await request<{ archive: ArchiveDetail }>(archivePath(name))).archive,

  createArchive: (input: CreateArchiveInput): Promise<{ arn: string }> =>
    request<{ arn: string }>(ARCHIVES_PATH, { method: 'POST', body: input }),

  updateArchive: (name: string, settings: ArchiveSettingsInput): Promise<{ arn: string }> =>
    request<{ arn: string }>(archivePath(name), { method: 'PUT', body: settings }),

  deleteArchive: (name: string): Promise<void> =>
    request<void>(archivePath(name), { method: 'DELETE' }),

  listReplays: async (): Promise<ReplaySummary[]> =>
    (await request<{ replays: ReplaySummary[] }>(REPLAYS_PATH)).replays,

  getReplay: async (name: string): Promise<ReplayDetail> =>
    (await request<{ replay: ReplayDetail }>(replayPath(name))).replay,

  startReplay: (input: StartReplayInput): Promise<{ arn: string }> =>
    request<{ arn: string }>(REPLAYS_PATH, { method: 'POST', body: input }),

  cancelReplay: (name: string): Promise<void> =>
    request<void>(`${replayPath(name)}/cancel`, { method: 'POST' }),
};
