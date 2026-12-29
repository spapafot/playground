import { request } from '../../api/client';
import type { WebAcl } from './waf-types';

export const wafApi = {
  listWebAcls: async (): Promise<WebAcl[]> =>
    (await request<{ webAcls: WebAcl[] }>('/waf/web-acls')).webAcls,
};
