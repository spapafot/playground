import { isEndpointGone } from './endpoint-format';
import type { EndpointSummary } from './endpoints-api';

/** A form page under one endpoint. */
export interface EndpointPage {
  segment: string;
  /** Also the text of the action that opens the page. */
  title: string;
  /** The details tab that shows the setting. */
  tab: string;
  /** Why this endpoint does not have the setting. */
  getMissingReason: (endpoint: EndpointSummary) => string | undefined;
}

export const MANAGE_ROUTE_TABLES: EndpointPage = {
  segment: 'manage-route-tables',
  title: 'Manage route tables',
  tab: 'route-tables',
  getMissingReason: ({ endpointType }) =>
    endpointType === 'Gateway' ? undefined : 'Only gateway endpoints have route tables.',
};

export const MANAGE_SUBNETS: EndpointPage = {
  segment: 'manage-subnets',
  title: 'Manage subnets',
  tab: 'subnets',
  getMissingReason: ({ endpointType }) =>
    endpointType === 'Interface' ? undefined : 'Only interface endpoints can change their subnets.',
};

export const MANAGE_SECURITY_GROUPS: EndpointPage = {
  segment: 'manage-security-groups',
  title: 'Manage security groups',
  tab: 'security-groups',
  getMissingReason: ({ endpointType }) =>
    endpointType === 'Interface' || endpointType === 'InstanceConnect'
      ? undefined
      : 'Only interface endpoints and EC2 Instance Connect Endpoints have security groups.',
};

export const MANAGE_POLICY: EndpointPage = {
  segment: 'manage-policy',
  title: 'Manage policy',
  tab: 'policy',
  getMissingReason: ({ policyDocument }) =>
    policyDocument === null ? 'This endpoint has no policy.' : undefined,
};

export const ENDPOINT_GONE_REASON = 'The endpoint is deleted.';

/** Why a page's form cannot be used for an endpoint, for its action and for a direct visit. */
export function getPageBlocker(page: EndpointPage, endpoint: EndpointSummary): string | undefined {
  return (
    page.getMissingReason(endpoint) ?? (isEndpointGone(endpoint) ? ENDPOINT_GONE_REASON : undefined)
  );
}
