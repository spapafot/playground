import type { RoutingPolicy } from '../../route53-types';

interface WizardPolicy {
  /** In "Define weighted record". */
  adjective: string;
  description: string;
}

/** What the wizard says about each policy, as the console does. */
export const WIZARD_POLICIES: Record<RoutingPolicy, WizardPolicy> = {
  simple: {
    adjective: 'simple',
    description: 'Use if you want all of your clients to receive the same response(s).',
  },
  weighted: {
    adjective: 'weighted',
    description:
      'Use when you have multiple resources that do the same job, and you want to specify the proportion of traffic that goes to each resource. For example: two or more EC2 instances.',
  },
  geolocation: {
    adjective: 'geolocation',
    description: 'Use when you want to route traffic based on the location of your users.',
  },
  latency: {
    adjective: 'latency',
    description:
      'Use when you have resources in multiple AWS Regions and you want to route traffic to the Region that provides the best latency.',
  },
  failover: {
    adjective: 'failover',
    description:
      'Use to route traffic to a resource when the resource is healthy, or to a different resource when the first resource is unhealthy.',
  },
  multivalue: {
    adjective: 'multivalue answer',
    description:
      'Use when you want Route 53 to respond to DNS queries with up to eight healthy records selected at random.',
  },
  'ip-based': {
    adjective: 'IP-based',
    description: 'Use to route traffic to locations of IP address ranges in CIDR notation.',
  },
  geoproximity: {
    adjective: 'geoproximity',
    description:
      'Use when you want Route 53 to route DNS queries to a certain geographic location.',
  },
  'az-affinity': {
    adjective: 'AZ affinity',
    description:
      'Use when you want to keep traffic in the same Availability Zone, Zone Group, or Region as the caller, with automatic fallback to a less specific location.',
  },
};
