import { request } from '../../api/client';
import type { Distribution } from './cloudfront-types';

export const cloudFrontApi = {
  listDistributions: async (): Promise<Distribution[]> =>
    (await request<{ distributions: Distribution[] }>('/cloudfront/distributions')).distributions,
};
