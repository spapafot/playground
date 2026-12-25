import { useQuery } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import type { ServiceRoleChoice } from '../../../components/service-role';
import { createWithServiceRole } from '../shared/new-service-role';
import { useInvalidatingMutation } from '../shared/use-invalidating-mutation';
import { accessGrantsApi } from './access-grants-api';
import type { TagMap, TagsChange } from '../s3-types';
import type {
  AccessGrant,
  AccessGrantsInstance,
  AccessGrantsLocation,
  GrantsResourceKind,
} from './access-grants-types';

/** The API module part that lists and creates the roles S3 Access Grants assumes. */
export const GRANTS_ROLE_SERVICE_ID = 's3/access-grants';
const NO_INSTANCE_MESSAGE = 'Create an S3 Access Grants instance before you register a location.';

const keys = {
  all: ['s3', 'access-grants'] as const,
  instance: ['s3', 'access-grants', 'instance'] as const,
  locations: ['s3', 'access-grants', 'locations'] as const,
  grants: ['s3', 'access-grants', 'grants'] as const,
};

/** The account's instance in this Region, or null when there is none. */
export function useAccessGrantsInstance() {
  return useQuery<AccessGrantsInstance | null, ApiError>({
    queryKey: keys.instance,
    queryFn: accessGrantsApi.getInstance,
  });
}

export function useCreateAccessGrantsInstance() {
  return useInvalidatingMutation(accessGrantsApi.createInstance, [keys.all]);
}

export function useDeleteAccessGrantsInstance() {
  return useInvalidatingMutation<void>(accessGrantsApi.deleteInstance, [keys.instance]);
}

export function usePutAccessGrantsPolicy() {
  return useInvalidatingMutation(accessGrantsApi.putPolicy, [keys.instance]);
}

export function useDeleteAccessGrantsPolicy() {
  return useInvalidatingMutation<void>(accessGrantsApi.deletePolicy, [keys.instance]);
}

export function useSetAccessGrantsTags() {
  return useInvalidatingMutation(accessGrantsApi.setTags, [keys.instance]);
}

export function useAccessGrantsLocations() {
  return useQuery<AccessGrantsLocation[], ApiError>({
    queryKey: keys.locations,
    queryFn: accessGrantsApi.listLocations,
  });
}

export function useRegisterLocation() {
  return useInvalidatingMutation(
    async ({ scope, role }: { scope: string; role: ServiceRoleChoice }) =>
      createWithServiceRole(
        role,
        GRANTS_ROLE_SERVICE_ID,
        (roleArn) => accessGrantsApi.registerLocation({ scope, roleArn }),
        async () => {
          if (!(await accessGrantsApi.getInstance())) throw new Error(NO_INSTANCE_MESSAGE);
        },
      ),
    [keys.locations],
  );
}

export function useSetLocationRole(id: string) {
  return useInvalidatingMutation(
    async (role: ServiceRoleChoice) =>
      createWithServiceRole(role, GRANTS_ROLE_SERVICE_ID, (roleArn) =>
        accessGrantsApi.setLocationRole(id, roleArn),
      ),
    [keys.locations],
  );
}

export function useDeregisterLocation() {
  return useInvalidatingMutation(accessGrantsApi.deregisterLocation, [keys.locations]);
}

export function useAccessGrants() {
  return useQuery<AccessGrant[], ApiError>({
    queryKey: keys.grants,
    queryFn: accessGrantsApi.listGrants,
  });
}

export function useCreateAccessGrant() {
  return useInvalidatingMutation(accessGrantsApi.createGrant, [keys.grants]);
}

function resourceTagsKey(kind: GrantsResourceKind, id: string) {
  return ['s3', 'access-grants', kind, id, 'tags'] as const;
}

export function useGrantsResourceTags(kind: GrantsResourceKind, id: string) {
  return useQuery<TagMap, ApiError>({
    queryKey: resourceTagsKey(kind, id),
    queryFn: () => accessGrantsApi.getResourceTags(kind, id),
  });
}

export function useSetGrantsResourceTags(kind: GrantsResourceKind, id: string) {
  return useInvalidatingMutation(
    (change: TagsChange) => accessGrantsApi.setResourceTags(kind, id, change),
    [resourceTagsKey(kind, id)],
  );
}

export function useDeleteAccessGrant() {
  return useInvalidatingMutation(accessGrantsApi.deleteGrant, [keys.grants]);
}
