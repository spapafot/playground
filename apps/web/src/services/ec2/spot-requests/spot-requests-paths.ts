import { EC2_BASE_PATH } from '../ec2-paths';

const SPOT_REQUESTS_PATH = `${EC2_BASE_PATH}/spot-requests`;
const CREATE_FLEET_PATH = `${SPOT_REQUESTS_PATH}/create-fleet`;

export const spotRequestPaths = {
  list: SPOT_REQUESTS_PATH,
  createFleetPattern: CREATE_FLEET_PATH,
  /** With a template, "Create Spot Fleet" of the launch template pages. */
  createFleet: (template?: { launchTemplateId: string; version?: string }) => {
    if (!template) return CREATE_FLEET_PATH;
    const query = new URLSearchParams({ launchTemplateId: template.launchTemplateId });
    if (template.version !== undefined) query.set('version', template.version);
    return `${CREATE_FLEET_PATH}?${query.toString()}`;
  },
  pricingHistory: `${SPOT_REQUESTS_PATH}/pricing-history`,
  placementScore: `${SPOT_REQUESTS_PATH}/placement-score`,
  detailPattern: `${SPOT_REQUESTS_PATH}/:requestId`,
  detail: (requestId: string) => `${SPOT_REQUESTS_PATH}/${encodeURIComponent(requestId)}`,
};
