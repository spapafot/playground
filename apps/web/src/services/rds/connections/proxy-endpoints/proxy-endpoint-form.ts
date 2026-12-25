import type { ModifyProxyEndpointInput, ProxyEndpoint, ProxyTarget } from '../connections-types';
import { sameList } from '../proxies/proxy-changes';
import { NO_SECURITY_GROUP_TEXT } from '../proxies/proxy-form';

export const PROXY_ENDPOINT_NAME_MAX = 63;

/** Why Edit and Delete are off for the endpoint that RDS made with the proxy. */
export function defaultEndpointReason(endpoint: ProxyEndpoint | undefined): string | undefined {
  return endpoint?.isDefault
    ? 'The default endpoint of a proxy cannot be changed or deleted.'
    : undefined;
}

/** Whether every target is a DB instance outside a cluster, so that there is no reader. */
export function hasOnlyInstances(targets: readonly ProxyTarget[]): boolean {
  return (
    targets.length > 0 &&
    targets.every((target) => target.type === 'RDS_INSTANCE' && !target.trackedClusterId)
  );
}

export interface EditEndpointValues {
  name: string;
  securityGroupIds: string[];
}

export function openedEndpointValues(endpoint: ProxyEndpoint): EditEndpointValues {
  return { name: endpoint.name, securityGroupIds: endpoint.securityGroupIds };
}

/**
 * RDS names the default group of the VPC only for a new endpoint, and says nothing about a change
 * to no group. The emulator then keeps none, so the last group has to be replaced, not removed.
 */
export function endpointGroupsError(
  opened: ProxyEndpoint,
  securityGroupIds: readonly string[],
): string | null {
  return securityGroupIds.length === 0 && opened.securityGroupIds.length > 0
    ? NO_SECURITY_GROUP_TEXT
    : null;
}

/** What a save sends, or null when nothing was changed. */
export function endpointChanges(
  opened: ProxyEndpoint,
  { name, securityGroupIds }: EditEndpointValues,
): ModifyProxyEndpointInput | null {
  const isRenamed = name !== opened.name;
  const hasOtherGroups = !sameList(opened.securityGroupIds, securityGroupIds);
  if (!isRenamed && !hasOtherGroups) return null;
  return {
    ...(isRenamed && { newName: name }),
    ...(hasOtherGroups && {
      securityGroupIds,
      loaded: { securityGroupIds: opened.securityGroupIds },
    }),
  };
}
