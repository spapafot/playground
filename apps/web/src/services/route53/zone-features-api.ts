import { request } from '../../api/client';
import { zoneApiPath } from './route53-api';
import type {
  ChangeBatch,
  Dnssec,
  GuardrailStatuses,
  HostedZoneTier,
  KeySigningKey,
  NewKeySigningKey,
  RecordChange,
  RecordProtection,
} from './route53-types';

/** What the tier of a zone decides about, its record protections and the history of its changes. */
export const zoneFeaturesApi = {
  changeTier: (zoneId: string, tier: HostedZoneTier): Promise<void> =>
    request<void>(zoneApiPath(zoneId, '/tier'), { method: 'PUT', body: { tier } }),

  /** Only the checks to switch. */
  saveGuardrails: (zoneId: string, guardrails: GuardrailStatuses): Promise<void> =>
    request<void>(zoneApiPath(zoneId, '/guardrails'), { method: 'PUT', body: { guardrails } }),

  setAcceleratedRecovery: (zoneId: string, isEnabled: boolean): Promise<void> =>
    request<void>(zoneApiPath(zoneId, '/accelerated-recovery'), {
      method: 'PUT',
      body: { isEnabled },
    }),

  getDnssec: async (zoneId: string): Promise<Dnssec> =>
    (await request<{ dnssec: Dnssec }>(zoneApiPath(zoneId, '/dnssec'))).dnssec,

  /** Without a new key the zone is signed with the active ones that it has. */
  enableSigning: (zoneId: string, newKey: NewKeySigningKey | null): Promise<void> =>
    request<void>(zoneApiPath(zoneId, '/dnssec/enable'), { method: 'POST', body: { newKey } }),

  disableSigning: (zoneId: string): Promise<void> =>
    request<void>(zoneApiPath(zoneId, '/dnssec/disable'), { method: 'POST' }),

  createKeySigningKey: async (
    zoneId: string,
    key: NewKeySigningKey & { isActive: boolean },
  ): Promise<KeySigningKey> =>
    (
      await request<{ keySigningKey: KeySigningKey }>(zoneApiPath(zoneId, '/key-signing-keys'), {
        method: 'POST',
        body: key,
      })
    ).keySigningKey,

  changeKeySigningKeyStatus: (zoneId: string, name: string, isActive: boolean): Promise<void> =>
    request<void>(zoneApiPath(zoneId, `/key-signing-keys/${encodeURIComponent(name)}/status`), {
      method: 'PUT',
      body: { isActive },
    }),

  deleteKeySigningKey: (zoneId: string, name: string): Promise<void> =>
    request<void>(zoneApiPath(zoneId, `/key-signing-keys/${encodeURIComponent(name)}`), {
      method: 'DELETE',
    }),

  listChangeBatches: async (zoneId: string): Promise<ChangeBatch[]> =>
    (await request<{ changeBatches: ChangeBatch[] }>(zoneApiPath(zoneId, '/change-batches')))
      .changeBatches,

  listRecordChanges: async (zoneId: string): Promise<RecordChange[]> =>
    (await request<{ recordChanges: RecordChange[] }>(zoneApiPath(zoneId, '/record-changes')))
      .recordChanges,

  listProtections: async (zoneId: string): Promise<RecordProtection[]> =>
    (await request<{ protections: RecordProtection[] }>(zoneApiPath(zoneId, '/record-protections')))
      .protections,

  addProtections: (zoneId: string, protections: RecordProtection[]): Promise<void> =>
    request<void>(zoneApiPath(zoneId, '/record-protections'), {
      method: 'POST',
      body: { protections },
    }),

  removeProtections: (
    zoneId: string,
    protections: Pick<RecordProtection, 'recordName' | 'recordType'>[],
  ): Promise<void> =>
    request<void>(zoneApiPath(zoneId, '/record-protections/delete'), {
      method: 'POST',
      body: { protections },
    }),
};
