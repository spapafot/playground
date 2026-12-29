import { request } from '../../api/client';
import type { HostedZone } from './route53-types';

export const route53Api = {
  listHostedZones: async (): Promise<HostedZone[]> =>
    (await request<{ hostedZones: HostedZone[] }>('/route53/hosted-zones')).hostedZones,
};
