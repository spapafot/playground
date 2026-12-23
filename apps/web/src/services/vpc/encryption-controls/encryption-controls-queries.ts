import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { createResourceQueries } from '../resource-queries';
import { useVpcMutation } from '../vpc-mutations';
import { vpcQueryKeys } from '../vpc-query-keys';
import {
  type EncryptionBlockingResource,
  type EncryptionControlDetail,
  encryptionControlsApi,
  type ModifyEncryptionControlInput,
} from './encryption-controls-api';

const AREA = 'encryption-controls';

/** The control and each exclusion take a moment to change. */
function isChanging({ state, exclusions }: EncryptionControlDetail): boolean {
  return [state, ...exclusions.map((exclusion) => exclusion.state)].some(
    (value) => value !== null && (value.endsWith('ing') || value.endsWith('-in-progress')),
  );
}

export const {
  useList: useEncryptionControls,
  useOne: useEncryptionControl,
  useCreate: useCreateEncryptionControl,
  useDelete: useDeleteEncryptionControl,
} = createResourceQueries({
  area: AREA,
  api: encryptionControlsApi,
  alsoChanges: ['vpcs'],
  isChanging,
});

export function useEncryptionBlockingResources(
  id: string,
): UseQueryResult<EncryptionBlockingResource[], ApiError> {
  return useQuery<EncryptionBlockingResource[], ApiError>({
    queryKey: [...vpcQueryKeys.resource(AREA, id), 'blocking-resources'],
    queryFn: () => encryptionControlsApi.listBlockingResources(id),
  });
}

export function useModifyEncryptionControl(id: string) {
  return useVpcMutation<void, ModifyEncryptionControlInput>(
    (input) => encryptionControlsApi.modify(id, input),
    { vpc: [AREA, 'vpcs'] },
  );
}
