import { request } from '../../api/client';
import type {
  Behavior,
  BucketAccess,
  CreateDistributionInput,
  Distribution,
  DistributionDetail,
  DistributionSettings,
  Edit,
  ErrorResponse,
  Invalidation,
  InvalidationSummary,
  Origin,
  OriginAccessControl,
  OriginAccessControlDetail,
  OriginAccessControlSettings,
  OriginGroup,
  OriginOption,
  OriginOptionKind,
  PolicyOptions,
  Tags,
} from './cloudfront-types';

const DISTRIBUTIONS = '/cloudfront/distributions';
const ACCESS_CONTROLS = '/cloudfront/origin-access-controls';

function distributionPath(id: string, part = ''): string {
  return `${DISTRIBUTIONS}/${encodeURIComponent(id)}${part}`;
}

function bucketAccessPath(id: string, originId: string): string {
  return distributionPath(id, `/origins/${encodeURIComponent(originId)}/bucket-access`);
}

export const cloudFrontApi = {
  listDistributions: async (): Promise<Distribution[]> =>
    (await request<{ distributions: Distribution[] }>(DISTRIBUTIONS)).distributions,
  getDistribution: async (id: string): Promise<DistributionDetail> =>
    (await request<{ distribution: DistributionDetail }>(distributionPath(id))).distribution,
  createDistribution: async (input: CreateDistributionInput): Promise<{ id: string }> =>
    (
      await request<{ distribution: { id: string } }>(DISTRIBUTIONS, {
        method: 'POST',
        body: input,
      })
    ).distribution,
  setEnabled: (id: string, isEnabled: boolean) =>
    request<void>(distributionPath(id, '/state'), { method: 'PUT', body: { isEnabled } }),
  deleteDistribution: (id: string) => request<void>(distributionPath(id), { method: 'DELETE' }),
  updateSettings: (id: string, edit: Edit<DistributionSettings>) =>
    request<void>(distributionPath(id, '/settings'), { method: 'PUT', body: edit }),
  updateTags: (id: string, change: { tags: Tags; loaded: Tags }) =>
    request<void>(distributionPath(id, '/tags'), { method: 'PUT', body: change }),

  createOrigin: (id: string, origin: Origin) =>
    request<unknown>(distributionPath(id, '/origins'), { method: 'POST', body: origin }),
  updateOrigin: (id: string, edit: Edit<Origin>) =>
    request<void>(distributionPath(id, '/origins'), { method: 'PUT', body: edit }),
  deleteOrigin: (id: string, originId: string) =>
    request<void>(distributionPath(id, `/origins/${encodeURIComponent(originId)}`), {
      method: 'DELETE',
    }),
  getBucketAccess: async (id: string, originId: string): Promise<BucketAccess> =>
    (await request<{ bucketAccess: BucketAccess }>(bucketAccessPath(id, originId))).bucketAccess,
  grantBucketAccess: (id: string, originId: string) =>
    request<void>(bucketAccessPath(id, originId), { method: 'POST' }),
  createOriginGroup: (id: string, group: OriginGroup) =>
    request<unknown>(distributionPath(id, '/origin-groups'), { method: 'POST', body: group }),
  updateOriginGroup: (id: string, edit: Edit<OriginGroup>) =>
    request<void>(distributionPath(id, '/origin-groups'), { method: 'PUT', body: edit }),
  deleteOriginGroup: (id: string, groupId: string) =>
    request<void>(distributionPath(id, `/origin-groups/${encodeURIComponent(groupId)}`), {
      method: 'DELETE',
    }),

  createBehavior: (id: string, behavior: Behavior) =>
    request<unknown>(distributionPath(id, '/behaviors'), { method: 'POST', body: behavior }),
  updateBehavior: (id: string, edit: Edit<Behavior>) =>
    request<void>(distributionPath(id, '/behaviors'), { method: 'PUT', body: edit }),
  deleteBehavior: (id: string, pathPattern: string) =>
    request<void>(
      distributionPath(id, `/behaviors?pathPattern=${encodeURIComponent(pathPattern)}`),
      { method: 'DELETE' },
    ),
  reorderBehaviors: (id: string, order: { pathPatterns: string[]; loaded: string[] }) =>
    request<void>(distributionPath(id, '/behavior-order'), { method: 'PUT', body: order }),

  createErrorResponse: (id: string, response: ErrorResponse) =>
    request<unknown>(distributionPath(id, '/error-responses'), { method: 'POST', body: response }),
  updateErrorResponse: (id: string, edit: Edit<ErrorResponse>) =>
    request<void>(distributionPath(id, '/error-responses'), { method: 'PUT', body: edit }),
  deleteErrorResponse: (id: string, errorCode: number) =>
    request<void>(distributionPath(id, `/error-responses/${errorCode}`), { method: 'DELETE' }),

  listInvalidations: async (id: string): Promise<InvalidationSummary[]> =>
    (
      await request<{ invalidations: InvalidationSummary[] }>(
        distributionPath(id, '/invalidations'),
      )
    ).invalidations,
  getInvalidation: async (id: string, invalidationId: string): Promise<Invalidation> =>
    (
      await request<{ invalidation: Invalidation }>(
        distributionPath(id, `/invalidations/${encodeURIComponent(invalidationId)}`),
      )
    ).invalidation,
  createInvalidation: async (id: string, paths: string[]): Promise<Invalidation> =>
    (
      await request<{ invalidation: Invalidation }>(distributionPath(id, '/invalidations'), {
        method: 'POST',
        body: { paths },
      })
    ).invalidation,

  listAccessControls: async (): Promise<OriginAccessControl[]> =>
    (await request<{ originAccessControls: OriginAccessControl[] }>(ACCESS_CONTROLS))
      .originAccessControls,
  getAccessControl: async (id: string): Promise<OriginAccessControlDetail> =>
    (
      await request<{ originAccessControl: OriginAccessControlDetail }>(
        `${ACCESS_CONTROLS}/${encodeURIComponent(id)}`,
      )
    ).originAccessControl,
  createAccessControl: async (settings: OriginAccessControlSettings): Promise<{ id: string }> =>
    (
      await request<{ originAccessControl: { id: string } }>(ACCESS_CONTROLS, {
        method: 'POST',
        body: settings,
      })
    ).originAccessControl,
  updateAccessControl: (id: string, edit: Edit<OriginAccessControlSettings>) =>
    request<void>(`${ACCESS_CONTROLS}/${encodeURIComponent(id)}`, { method: 'PUT', body: edit }),
  deleteAccessControl: (id: string) =>
    request<void>(`${ACCESS_CONTROLS}/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getPolicyOptions: () => request<PolicyOptions>('/cloudfront/policy-options'),
  listOriginOptions: async (kind: OriginOptionKind): Promise<OriginOption[]> =>
    (await request<{ originOptions: OriginOption[] }>(`/cloudfront/origin-options/${kind}`))
      .originOptions,
};
