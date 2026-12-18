import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { objectActionsApi } from '../object-actions/object-actions-api';
import { s3QueryKeys } from '../s3-queries';
import type { AccessControlList, ObjectRef } from '../s3-types';

export function useObjectAcl(
  bucketName: string,
  object: ObjectRef,
): UseQueryResult<AccessControlList, ApiError> {
  return useQuery<AccessControlList, ApiError>({
    queryKey: [...s3QueryKeys.object(bucketName, object), 'acl'],
    queryFn: () => objectActionsApi.getAcl(bucketName, object),
  });
}
