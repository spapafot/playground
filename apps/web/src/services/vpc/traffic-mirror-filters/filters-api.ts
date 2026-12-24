import { request } from '../../../api/client';
import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';
import type { NameAndTagsInput } from '../components/CreateResourceForm';
import type { PortRange } from '../components/rule-values';
import { createResourceApi } from '../resource-api';

/** Inbound and outbound, as the API names them. */
export type MirrorDirection = 'ingress' | 'egress';
export type MirrorRuleAction = 'accept' | 'reject';

export interface MirrorRuleSettings {
  ruleNumber: number;
  ruleAction: MirrorRuleAction;
  /** A protocol number; null for all protocols. */
  protocol: number | null;
  /** null for all ports. */
  sourcePortRange: PortRange | null;
  destinationPortRange: PortRange | null;
  sourceCidrBlock: string;
  destinationCidrBlock: string;
  description: string | null;
}

export interface MirrorRule {
  ruleId: string;
  ruleNumber: number | null;
  ruleAction: string | null;
  protocol: number | null;
  sourcePortRange: PortRange | null;
  destinationPortRange: PortRange | null;
  sourceCidrBlock: string | null;
  destinationCidrBlock: string | null;
  description: string | null;
}

/** Mirrors TrafficMirrorFilterSummary of /api/vpc/traffic-mirror-filters. */
export interface TrafficMirrorFilterSummary {
  trafficMirrorFilterId: string;
  name: string | null;
  description: string | null;
  mirrorsAmazonDns: boolean;
  inboundRules: MirrorRule[];
  outboundRules: MirrorRule[];
  tags: Ec2Tag[];
}

export interface TrafficMirrorFilterSettings {
  description?: string;
  mirrorsAmazonDns: boolean;
  inboundRules: MirrorRuleSettings[];
  outboundRules: MirrorRuleSettings[];
}

const resourceApi = createResourceApi<
  TrafficMirrorFilterSummary,
  TrafficMirrorFilterSettings & NameAndTagsInput
>({
  segment: 'traffic-mirror-filters',
  singular: 'trafficMirrorFilter',
  plural: 'trafficMirrorFilters',
});

const rulePath = (filterId: string, ruleId: string) =>
  `${resourceApi.pathOf(filterId)}/rules/${encodeURIComponent(ruleId)}`;

export const filtersApi = {
  ...resourceApi,

  updateNetworkServices: (
    filterId: string,
    change: Pick<TrafficMirrorFilterSettings, 'mirrorsAmazonDns'>,
  ): Promise<void> =>
    request<void>(resourceApi.pathOf(filterId), { method: 'PATCH', body: change }),

  addRule: (
    filterId: string,
    direction: MirrorDirection,
    rule: MirrorRuleSettings,
  ): Promise<unknown> =>
    request(`${resourceApi.pathOf(filterId)}/rules`, {
      method: 'POST',
      body: { direction, rule },
    }),
  /** The API keeps the settings that are left out. */
  updateRule: (
    filterId: string,
    ruleId: string,
    changes: Partial<MirrorRuleSettings>,
  ): Promise<void> => request<void>(rulePath(filterId, ruleId), { method: 'PATCH', body: changes }),
  deleteRule: (filterId: string, ruleId: string): Promise<void> =>
    request<void>(rulePath(filterId, ruleId), { method: 'DELETE' }),
};
