import { request } from '../../../api/client';
import { AGENTCORE_API_PATH } from '../agentcore-api';
import type {
  ConsentPortal,
  ConsentPortalSummary,
  CreateConsentPortalInput,
  UpdateConsentPortalInput,
} from './consent-portals-types';

/** The API paths of this area, also used by the page tests. */
export const consentPortalsApiPaths = {
  portals: `${AGENTCORE_API_PATH}/consent-portals`,
  portal: (id: string) => `${AGENTCORE_API_PATH}/consent-portals/${encodeURIComponent(id)}`,
};

interface ConsentPortalAnswer {
  consentPortal: ConsentPortal;
}

export async function listConsentPortals(): Promise<ConsentPortalSummary[]> {
  const { consentPortals } = await request<{ consentPortals: ConsentPortalSummary[] }>(
    consentPortalsApiPaths.portals,
  );
  return consentPortals;
}

export async function getConsentPortal(id: string): Promise<ConsentPortal> {
  return (await request<ConsentPortalAnswer>(consentPortalsApiPaths.portal(id))).consentPortal;
}

export async function createConsentPortal(input: CreateConsentPortalInput): Promise<ConsentPortal> {
  const options = { method: 'POST', body: input } as const;
  return (await request<ConsentPortalAnswer>(consentPortalsApiPaths.portals, options))
    .consentPortal;
}

export async function updateConsentPortal(
  id: string,
  input: UpdateConsentPortalInput,
): Promise<ConsentPortal> {
  const options = { method: 'PATCH', body: input } as const;
  return (await request<ConsentPortalAnswer>(consentPortalsApiPaths.portal(id), options))
    .consentPortal;
}

export function deleteConsentPortal(id: string): Promise<void> {
  return request<void>(consentPortalsApiPaths.portal(id), { method: 'DELETE' });
}
