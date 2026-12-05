import { request } from '../../../api/client';
import type {
  CreatedKeyPair,
  CreateKeyPairInput,
  ImportKeyPairInput,
  KeyPairSummary,
} from './key-pair-types';

const KEY_PAIRS_API_PATH = '/ec2/key-pairs';

/** Creates a key pair; the answer holds the private key, which EC2 never returns again. */
export async function createKeyPair(input: CreateKeyPairInput): Promise<CreatedKeyPair> {
  return (
    await request<{ keyPair: CreatedKeyPair }>(KEY_PAIRS_API_PATH, { method: 'POST', body: input })
  ).keyPair;
}

export const keyPairsApi = {
  listKeyPairs: async (): Promise<KeyPairSummary[]> =>
    (await request<{ keyPairs: KeyPairSummary[] }>(KEY_PAIRS_API_PATH)).keyPairs,

  createKeyPair,

  importKeyPair: async (input: ImportKeyPairInput): Promise<KeyPairSummary> =>
    (
      await request<{ keyPair: KeyPairSummary }>(`${KEY_PAIRS_API_PATH}/import`, {
        method: 'POST',
        body: input,
      })
    ).keyPair,

  deleteKeyPair: (keyPairId: string): Promise<void> =>
    request<void>(`${KEY_PAIRS_API_PATH}/${encodeURIComponent(keyPairId)}`, { method: 'DELETE' }),
};
