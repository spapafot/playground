import { request } from '../../../api/client';
import type {
  CancelSpotRequestsInput,
  CreateSpotFleetInput,
  PlacementScoreInput,
  SpotFleetEvent,
  SpotFleetInstance,
  SpotFleetRole,
  SpotPlacementScore,
  SpotPricePoint,
  SpotPriceQuery,
  SpotRequest,
} from './spot-request-types';

const API_PATH = '/ec2/spot-requests';

function fleetPath(fleetId: string, part: string): string {
  return `${API_PATH}/fleets/${encodeURIComponent(fleetId)}/${part}`;
}

export const spotRequestsApi = {
  list: async (): Promise<SpotRequest[]> =>
    (await request<{ spotRequests: SpotRequest[] }>(API_PATH)).spotRequests,

  get: async (requestId: string): Promise<SpotRequest> =>
    (await request<{ spotRequest: SpotRequest }>(`${API_PATH}/${encodeURIComponent(requestId)}`))
      .spotRequest,

  listFleetInstances: async (fleetId: string): Promise<SpotFleetInstance[]> =>
    (await request<{ instances: SpotFleetInstance[] }>(fleetPath(fleetId, 'instances'))).instances,

  listFleetHistory: async (fleetId: string): Promise<SpotFleetEvent[]> =>
    (await request<{ events: SpotFleetEvent[] }>(fleetPath(fleetId, 'history'))).events,

  createFleet: async (input: CreateSpotFleetInput): Promise<string> =>
    (await request<{ requestId: string }>(`${API_PATH}/fleets`, { method: 'POST', body: input }))
      .requestId,

  /** The request in the form that `aws ec2 request-spot-fleet` reads. */
  getFleetConfig: async (input: CreateSpotFleetInput): Promise<Record<string, unknown>> =>
    (
      await request<{ config: Record<string, unknown> }>(`${API_PATH}/fleets/config`, {
        method: 'POST',
        body: input,
      })
    ).config,

  /** EC2 keeps a setting that is left out. */
  modifyFleet: (
    fleetId: string,
    input: { targetCapacity?: number; terminateExcess?: boolean },
  ): Promise<void> =>
    request<void>(fleetPath(fleetId, 'target-capacity'), { method: 'PUT', body: input }),

  cancel: (input: CancelSpotRequestsInput): Promise<void> =>
    request<void>(`${API_PATH}/cancel`, { method: 'POST', body: input }),

  listFleetRoles: async (): Promise<SpotFleetRole[]> =>
    (await request<{ roles: SpotFleetRole[] }>(`${API_PATH}/fleet-roles`)).roles,

  listRegions: async (): Promise<string[]> =>
    (await request<{ regions: string[] }>(`${API_PATH}/regions`)).regions,

  listPrices: async ({
    instanceType,
    platform,
    days,
  }: SpotPriceQuery): Promise<SpotPricePoint[]> => {
    const query = new URLSearchParams({ instanceType, platform, days: String(days) });
    const path = `${API_PATH}/price-history?${query.toString()}`;
    return (await request<{ prices: SpotPricePoint[] }>(path)).prices;
  },

  scorePlacement: async (input: PlacementScoreInput): Promise<SpotPlacementScore[]> =>
    (
      await request<{ scores: SpotPlacementScore[] }>(`${API_PATH}/placement-scores`, {
        method: 'POST',
        body: input,
      })
    ).scores,
};
