import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { ec2QueryKeys, invalidateEc2Areas } from '../ec2-query-keys';
import { runEach, type BatchResult } from '../security-groups/run-each';
import { downloadPrivateKey } from './download-private-key';
import { keyPairsApi } from './key-pairs-api';
import type {
  CreatedKeyPair,
  CreateKeyPairInput,
  ImportKeyPairInput,
  KeyPairSummary,
} from './key-pair-types';

export const keyPairQueryKeys = {
  list: [...ec2QueryKeys.area('key-pairs'), 'list'] as const,
};

export function useKeyPairs(): UseQueryResult<KeyPairSummary[], ApiError> {
  return useQuery<KeyPairSummary[], ApiError>({
    queryKey: keyPairQueryKeys.list,
    queryFn: keyPairsApi.listKeyPairs,
  });
}

/** The created key pair without its private key, which only went to the downloaded file. */
export type DownloadedKeyPair = Omit<CreatedKeyPair, 'keyMaterial'>;

/**
 * Creates a key pair and downloads its private key file right away. The key stays out of the
 * mutation's result, so no cache keeps it. The launch form's "Create new key pair" modal uses
 * this too.
 */
export function useCreateKeyPair(): UseMutationResult<
  DownloadedKeyPair,
  ApiError,
  CreateKeyPairInput
> {
  const queryClient = useQueryClient();
  return useMutation<DownloadedKeyPair, ApiError, CreateKeyPairInput>({
    mutationFn: async (input) => {
      const { keyMaterial, ...keyPair } = await keyPairsApi.createKeyPair(input);
      downloadPrivateKey(keyPair.keyName, input.keyFormat, keyMaterial);
      return keyPair;
    },
    onSuccess: () => invalidateEc2Areas(queryClient, ['key-pairs']),
  });
}

export function useImportKeyPair(): UseMutationResult<
  KeyPairSummary,
  ApiError,
  ImportKeyPairInput
> {
  const queryClient = useQueryClient();
  return useMutation<KeyPairSummary, ApiError, ImportKeyPairInput>({
    mutationFn: keyPairsApi.importKeyPair,
    onSuccess: () => invalidateEc2Areas(queryClient, ['key-pairs']),
  });
}

export function useDeleteKeyPairs(): UseMutationResult<
  BatchResult<KeyPairSummary>,
  ApiError,
  readonly KeyPairSummary[]
> {
  const queryClient = useQueryClient();
  return useMutation<BatchResult<KeyPairSummary>, ApiError, readonly KeyPairSummary[]>({
    mutationFn: (keyPairs) =>
      runEach(keyPairs, (keyPair) => keyPairsApi.deleteKeyPair(keyPair.keyPairId)),
    onSuccess: () => invalidateEc2Areas(queryClient, ['key-pairs']),
  });
}
