import { canHoldInstance, HOST_TENANCY } from '../dedicated-hosts/dedicated-host-rules';
import type { DedicatedHost } from '../dedicated-hosts/dedicated-host-types';
import type { LaunchDraft } from './launch-draft';

type HostDraft = Pick<
  LaunchDraft,
  'tenancy' | 'hostId' | 'spot' | 'placementGroupName' | 'instanceType'
>;

interface HostContext {
  /** Unknown while they load, and never checked for a template: it is launched later. */
  hosts: readonly DedicatedHost[] | undefined;
  subnetZone: string | null;
  isLaunch: boolean;
}

/** The emulator starts an instance on any host, whether it fits or not, so the form checks it. */
export function validateHost(draft: HostDraft, context: HostContext): string | undefined {
  if (draft.tenancy !== HOST_TENANCY) return undefined;
  if (draft.spot) return 'A Spot Instance cannot run on a Dedicated Host.';
  if (draft.placementGroupName) {
    return 'An instance on a Dedicated Host cannot be in a placement group.';
  }
  if (!draft.hostId) return 'Select a Dedicated Host.';
  if (!context.isLaunch || !context.hosts) return undefined;
  const host = context.hosts.find((item) => item.hostId === draft.hostId);
  if (!host) {
    return `The Dedicated Host ${draft.hostId} does not exist in this Region. Select another one.`;
  }
  if (!canHoldInstance(host, { ...draft, availabilityZone: null })) {
    return 'The Dedicated Host cannot hold this instance. Select another one.';
  }
  const { availabilityZone } = host;
  if (context.subnetZone && availabilityZone && context.subnetZone !== availabilityZone) {
    return `The Dedicated Host is in ${availabilityZone}. Select a subnet in that zone.`;
  }
  return undefined;
}
