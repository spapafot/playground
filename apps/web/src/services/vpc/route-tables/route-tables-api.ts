import { request } from '../../../api/client';
import type { SaveSubnetAssociationsInput } from '../subnets/subnet-types';
import type {
  CreateRouteTableInput,
  RouteTableDetail,
  RouteTableSummary,
  RouteTargets,
  SaveGatewaysInput,
  SaveRoutesInput,
} from './route-table-types';

const ROUTE_TABLES_API_PATH = '/vpc/route-tables';

function routeTablePath(routeTableId: string): string {
  return `${ROUTE_TABLES_API_PATH}/${encodeURIComponent(routeTableId)}`;
}

export const routeTablesApi = {
  listRouteTables: async (vpcId?: string): Promise<RouteTableSummary[]> => {
    const query = vpcId ? `?vpcId=${encodeURIComponent(vpcId)}` : '';
    return (await request<{ routeTables: RouteTableSummary[] }>(`${ROUTE_TABLES_API_PATH}${query}`))
      .routeTables;
  },

  getRouteTable: async (routeTableId: string): Promise<RouteTableDetail> =>
    (await request<{ routeTable: RouteTableDetail }>(routeTablePath(routeTableId))).routeTable,

  getTargets: async (routeTableId: string): Promise<RouteTargets> =>
    (await request<{ targets: RouteTargets }>(`${routeTablePath(routeTableId)}/targets`)).targets,

  createRouteTable: async (input: CreateRouteTableInput): Promise<RouteTableSummary> =>
    (
      await request<{ routeTable: RouteTableSummary }>(ROUTE_TABLES_API_PATH, {
        method: 'POST',
        body: input,
      })
    ).routeTable,

  /** Replaces the editable routes; the API works out what to delete, replace and create. */
  saveRoutes: (routeTableId: string, input: SaveRoutesInput): Promise<void> =>
    request<void>(`${routeTablePath(routeTableId)}/routes`, { method: 'PUT', body: input }),

  /** The subnets that end up explicitly associated with the table. */
  saveSubnetAssociations: (
    routeTableId: string,
    input: SaveSubnetAssociationsInput,
  ): Promise<void> =>
    request<void>(`${routeTablePath(routeTableId)}/subnet-associations`, {
      method: 'PUT',
      body: input,
    }),

  /** The gateways that end up associated with the table. */
  saveEdgeAssociations: (routeTableId: string, input: SaveGatewaysInput): Promise<void> =>
    request<void>(`${routeTablePath(routeTableId)}/edge-associations`, {
      method: 'PUT',
      body: input,
    }),

  /** The virtual private gateways that add their routes to the table. */
  saveRoutePropagation: (routeTableId: string, input: SaveGatewaysInput): Promise<void> =>
    request<void>(`${routeTablePath(routeTableId)}/route-propagation`, {
      method: 'PUT',
      body: input,
    }),

  setMain: (routeTableId: string): Promise<void> =>
    request<void>(`${routeTablePath(routeTableId)}/main`, { method: 'POST' }),

  deleteRouteTable: (routeTableId: string): Promise<void> =>
    request<void>(routeTablePath(routeTableId), { method: 'DELETE' }),
};
