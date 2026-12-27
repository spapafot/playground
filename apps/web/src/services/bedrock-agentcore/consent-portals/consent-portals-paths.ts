import { agentCorePaths, pathSegment } from '../agentcore-paths';

const PORTALS_PATH = `${agentCorePaths.outboundAuth}/consent-portals`;

/** The pages of the consent portals, all reached from Outbound Auth. */
export const consentPortalPaths = {
  createPortal: `${PORTALS_PATH}/create`,
  portalPattern: `${PORTALS_PATH}/:portalId`,
  portal: (id: string) => `${PORTALS_PATH}/${pathSegment(id)}`,
  editPortalPattern: `${PORTALS_PATH}/:portalId/edit`,
  editPortal: (id: string) => `${PORTALS_PATH}/${pathSegment(id)}/edit`,
} as const;
