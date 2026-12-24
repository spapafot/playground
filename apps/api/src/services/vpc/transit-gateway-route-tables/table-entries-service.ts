import {
  AssociateTransitGatewayRouteTableCommand,
  CreateTransitGatewayPrefixListReferenceCommand,
  CreateTransitGatewayRouteCommand,
  DeleteTransitGatewayPrefixListReferenceCommand,
  DeleteTransitGatewayRouteCommand,
  DisableTransitGatewayRouteTablePropagationCommand,
  DisassociateTransitGatewayRouteTableCommand,
  type EC2Client,
  EnableTransitGatewayRouteTablePropagationCommand,
  ModifyTransitGatewayPrefixListReferenceCommand,
  ReplaceTransitGatewayRouteCommand,
} from '@aws-sdk/client-ec2';
import { VpcRequestError } from '../vpc-errors.js';

const HTTP_NOT_FOUND = 404;
const ROUTE_NOT_FOUND = 'InvalidRoute.NotFound';

/** What the tabs of a transit gateway route table add to it and take from it. */

/** Where the traffic goes: an attachment, or nowhere for null (a blackhole). */
type RouteTarget = string | null;

interface AttachmentOfTable {
  routeTableId: string;
  attachmentId: string;
}

interface StaticRouteInput {
  routeTableId: string;
  destination: string;
  target: RouteTarget;
}

interface PrefixListReferenceInput {
  routeTableId: string;
  prefixListId: string;
  target: RouteTarget;
}

function toAttachmentInput({ routeTableId, attachmentId }: AttachmentOfTable) {
  return { TransitGatewayRouteTableId: routeTableId, TransitGatewayAttachmentId: attachmentId };
}

function toTargetInput(target: RouteTarget) {
  return target === null ? { Blackhole: true } : { TransitGatewayAttachmentId: target };
}

function toRouteInput({ routeTableId, destination, target }: StaticRouteInput) {
  return {
    TransitGatewayRouteTableId: routeTableId,
    DestinationCidrBlock: destination,
    ...toTargetInput(target),
  };
}

function toReferenceInput({ routeTableId, prefixListId, target }: PrefixListReferenceInput) {
  return {
    TransitGatewayRouteTableId: routeTableId,
    PrefixListId: prefixListId,
    ...toTargetInput(target),
  };
}

export async function createAssociation(client: EC2Client, input: AttachmentOfTable) {
  await client.send(new AssociateTransitGatewayRouteTableCommand(toAttachmentInput(input)));
}

export async function deleteAssociation(client: EC2Client, input: AttachmentOfTable) {
  await client.send(new DisassociateTransitGatewayRouteTableCommand(toAttachmentInput(input)));
}

export async function createPropagation(client: EC2Client, input: AttachmentOfTable) {
  await client.send(new EnableTransitGatewayRouteTablePropagationCommand(toAttachmentInput(input)));
}

export async function deletePropagation(client: EC2Client, input: AttachmentOfTable) {
  await client.send(
    new DisableTransitGatewayRouteTablePropagationCommand(toAttachmentInput(input)),
  );
}

/** Says in plain words that a route was deleted elsewhere in the meantime. */
async function withMissingRouteCheck(
  { routeTableId, destination }: Pick<StaticRouteInput, 'routeTableId' | 'destination'>,
  request: Promise<unknown>,
): Promise<void> {
  try {
    await request;
  } catch (error) {
    if (!(error instanceof Error) || error.name !== ROUTE_NOT_FOUND) throw error;
    throw new VpcRequestError(
      ROUTE_NOT_FOUND,
      `The transit gateway route table ${routeTableId} has no static route for ${destination}.`,
      HTTP_NOT_FOUND,
    );
  }
}

export async function createStaticRoute(client: EC2Client, input: StaticRouteInput) {
  await client.send(new CreateTransitGatewayRouteCommand(toRouteInput(input)));
}

export async function replaceStaticRoute(client: EC2Client, input: StaticRouteInput) {
  await withMissingRouteCheck(
    input,
    client.send(new ReplaceTransitGatewayRouteCommand(toRouteInput(input))),
  );
}

export async function deleteStaticRoute(
  client: EC2Client,
  routeTableId: string,
  destination: string,
) {
  await withMissingRouteCheck(
    { routeTableId, destination },
    client.send(
      new DeleteTransitGatewayRouteCommand({
        TransitGatewayRouteTableId: routeTableId,
        DestinationCidrBlock: destination,
      }),
    ),
  );
}

export async function createPrefixListReference(
  client: EC2Client,
  input: PrefixListReferenceInput,
) {
  await client.send(new CreateTransitGatewayPrefixListReferenceCommand(toReferenceInput(input)));
}

export async function updatePrefixListReference(
  client: EC2Client,
  input: PrefixListReferenceInput,
) {
  await client.send(new ModifyTransitGatewayPrefixListReferenceCommand(toReferenceInput(input)));
}

export async function deletePrefixListReference(
  client: EC2Client,
  routeTableId: string,
  prefixListId: string,
) {
  await client.send(
    new DeleteTransitGatewayPrefixListReferenceCommand({
      TransitGatewayRouteTableId: routeTableId,
      PrefixListId: prefixListId,
    }),
  );
}
