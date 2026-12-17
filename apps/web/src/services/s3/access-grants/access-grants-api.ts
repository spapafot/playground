import { request } from '../../../api/client';
import type { TagMap } from '../s3-types';
import type {
  AccessGrant,
  AccessGrantsInstance,
  AccessGrantsLocation,
  CreateAccessGrantInput,
} from './access-grants-types';

const ACCESS_GRANTS_PATH = '/s3/access-grants';
const INSTANCE_PATH = `${ACCESS_GRANTS_PATH}/instance`;
const LOCATIONS_PATH = `${ACCESS_GRANTS_PATH}/locations`;
const GRANTS_PATH = `${ACCESS_GRANTS_PATH}/grants`;

export const accessGrantsApi = {
  getInstance: async () =>
    (await request<{ instance: AccessGrantsInstance | null }>(INSTANCE_PATH)).instance,
  createInstance: (tags: TagMap) =>
    request<unknown>(INSTANCE_PATH, {
      method: 'POST',
      body: Object.keys(tags).length > 0 ? { tags } : {},
    }),
  deleteInstance: () => request<void>(INSTANCE_PATH, { method: 'DELETE' }),
  putPolicy: (policy: string) =>
    request<void>(`${INSTANCE_PATH}/policy`, { method: 'PUT', body: { policy } }),
  deletePolicy: () => request<void>(`${INSTANCE_PATH}/policy`, { method: 'DELETE' }),
  setTags: (tags: TagMap) =>
    request<void>(`${INSTANCE_PATH}/tags`, { method: 'PUT', body: { tags } }),

  listLocations: async () =>
    (await request<{ locations: AccessGrantsLocation[] }>(LOCATIONS_PATH)).locations,
  registerLocation: (input: { scope: string; roleArn: string }) =>
    request<unknown>(LOCATIONS_PATH, { method: 'POST', body: input }),
  setLocationRole: (id: string, roleArn: string) =>
    request<void>(`${LOCATIONS_PATH}/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: { roleArn },
    }),
  deregisterLocation: (id: string) =>
    request<void>(`${LOCATIONS_PATH}/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  listGrants: async () => (await request<{ grants: AccessGrant[] }>(GRANTS_PATH)).grants,
  createGrant: async (input: CreateAccessGrantInput) =>
    (await request<{ grant: { id: string } }>(GRANTS_PATH, { method: 'POST', body: input })).grant,
  deleteGrant: (id: string) =>
    request<void>(`${GRANTS_PATH}/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};
