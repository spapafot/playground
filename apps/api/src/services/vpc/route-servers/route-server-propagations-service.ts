import {
  DisableRouteServerPropagationCommand,
  type EC2Client,
  EnableRouteServerPropagationCommand,
  GetRouteServerPropagationsCommand,
} from '@aws-sdk/client-ec2';
import { waitUntil } from '../vpcs/wait.js';

export interface RouteServerPropagation {
  routeTableId: string;
  /** "pending", "available" or "deleting". */
  state: string | null;
}

export async function listRouteServerPropagations(
  client: EC2Client,
  routeServerId: string,
): Promise<RouteServerPropagation[]> {
  const output = await client.send(
    new GetRouteServerPropagationsCommand({ RouteServerId: routeServerId }),
  );
  return (output.RouteServerPropagations ?? []).map((propagation) => ({
    routeTableId: propagation.RouteTableId ?? '',
    state: propagation.State ?? null,
  }));
}

export async function enableRouteServerPropagation(
  client: EC2Client,
  routeServerId: string,
  routeTableId: string,
): Promise<void> {
  await client.send(
    new EnableRouteServerPropagationCommand({
      RouteServerId: routeServerId,
      RouteTableId: routeTableId,
    }),
  );
}

/** Waits until the propagation is gone, so the route table can be chosen again. */
export async function disableRouteServerPropagation(
  client: EC2Client,
  routeServerId: string,
  routeTableId: string,
): Promise<void> {
  await client.send(
    new DisableRouteServerPropagationCommand({
      RouteServerId: routeServerId,
      RouteTableId: routeTableId,
    }),
  );
  await waitUntil(
    async () =>
      (await listRouteServerPropagations(client, routeServerId)).every(
        (propagation) => propagation.routeTableId !== routeTableId,
      ),
    `the end of the propagation to ${routeTableId}`,
  );
}
