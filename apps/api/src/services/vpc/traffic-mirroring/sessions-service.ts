import {
  CreateTrafficMirrorSessionCommand,
  DeleteTrafficMirrorSessionCommand,
  DescribeTrafficMirrorSessionsCommand,
  type EC2Client,
  ModifyTrafficMirrorSessionCommand,
  paginateDescribeTrafficMirrorSessions,
  type TrafficMirrorSession,
  TrafficMirrorSessionField,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, nameFromTags, toTags } from '../../ec2/ec2-mappers.js';
import { notFoundError } from '../vpc-errors.js';
import { collect } from '../vpc-pages.js';
import { nameTagSpecifications } from '../vpc-tags.js';
import { assertNoMirrorTarget } from './targets-service.js';

export interface TrafficMirrorSessionSummary {
  trafficMirrorSessionId: string;
  name: string | null;
  description: string | null;
  /** The mirror source. */
  networkInterfaceId: string | null;
  trafficMirrorTargetId: string | null;
  trafficMirrorFilterId: string | null;
  sessionNumber: number | null;
  /** The VXLAN ID (VNI). */
  virtualNetworkId: number | null;
  /** Bytes of each packet; null for the entire packet. */
  packetLength: number | null;
  ownerId: string | null;
  tags: Ec2Tag[];
}

export interface TrafficMirrorSessionSettings {
  trafficMirrorTargetId: string;
  trafficMirrorFilterId: string;
  sessionNumber: number;
  /** null lets AWS choose. */
  virtualNetworkId: number | null;
  packetLength: number | null;
  description: string | null;
}

export interface CreateTrafficMirrorSessionInput extends TrafficMirrorSessionSettings {
  name?: string;
  networkInterfaceId: string;
  tags: Ec2Tag[];
}

function toSessionSummary(session: TrafficMirrorSession): TrafficMirrorSessionSummary {
  return {
    trafficMirrorSessionId: session.TrafficMirrorSessionId ?? '',
    name: nameFromTags(session.Tags),
    description: session.Description || null,
    networkInterfaceId: session.NetworkInterfaceId ?? null,
    trafficMirrorTargetId: session.TrafficMirrorTargetId ?? null,
    trafficMirrorFilterId: session.TrafficMirrorFilterId ?? null,
    sessionNumber: session.SessionNumber ?? null,
    virtualNetworkId: session.VirtualNetworkId ?? null,
    packetLength: session.PacketLength ?? null,
    ownerId: session.OwnerId ?? null,
    tags: toTags(session.Tags),
  };
}

export async function listTrafficMirrorSessions(
  client: EC2Client,
): Promise<TrafficMirrorSessionSummary[]> {
  const sessions = await collect(
    paginateDescribeTrafficMirrorSessions({ client }, {}),
    (page) => page.TrafficMirrorSessions,
  );
  return sessions.map(toSessionSummary);
}

export async function getTrafficMirrorSession(
  client: EC2Client,
  sessionId: string,
): Promise<TrafficMirrorSessionSummary> {
  const output = await client.send(
    new DescribeTrafficMirrorSessionsCommand({ TrafficMirrorSessionIds: [sessionId] }),
  );
  const session = output.TrafficMirrorSessions?.[0];
  if (!session) {
    throw notFoundError(
      'InvalidTrafficMirrorSessionId.NotFound',
      'traffic mirror session',
      sessionId,
    );
  }
  return toSessionSummary(session);
}

function toSettingsInput(settings: Partial<TrafficMirrorSessionSettings>) {
  return {
    TrafficMirrorTargetId: settings.trafficMirrorTargetId,
    TrafficMirrorFilterId: settings.trafficMirrorFilterId,
    SessionNumber: settings.sessionNumber,
    VirtualNetworkId: settings.virtualNetworkId ?? undefined,
    PacketLength: settings.packetLength ?? undefined,
    Description: settings.description ?? undefined,
  };
}

export async function createTrafficMirrorSession(
  client: EC2Client,
  input: CreateTrafficMirrorSessionInput,
): Promise<TrafficMirrorSessionSummary> {
  await assertNoMirrorTarget(client, input.networkInterfaceId);
  const output = await client.send(
    new CreateTrafficMirrorSessionCommand({
      NetworkInterfaceId: input.networkInterfaceId,
      ...toSettingsInput(input),
      TagSpecifications: nameTagSpecifications('traffic-mirror-session', input.name, input.tags),
    }),
  );
  return toSessionSummary(output.TrafficMirrorSession ?? {});
}

/** The fields to empty. AWS keeps a field that the request only leaves out. */
function emptyFields(settings: Partial<TrafficMirrorSessionSettings>): TrafficMirrorSessionField[] {
  const values = [
    [TrafficMirrorSessionField.virtual_network_id, settings.virtualNetworkId],
    [TrafficMirrorSessionField.packet_length, settings.packetLength],
    [TrafficMirrorSessionField.description, settings.description],
  ] as const;
  return values.flatMap(([field, value]) => (value === null ? [field] : []));
}

export async function updateTrafficMirrorSession(
  client: EC2Client,
  sessionId: string,
  settings: Partial<TrafficMirrorSessionSettings>,
): Promise<void> {
  const removeFields = emptyFields(settings);
  await client.send(
    new ModifyTrafficMirrorSessionCommand({
      TrafficMirrorSessionId: sessionId,
      ...toSettingsInput(settings),
      RemoveFields: removeFields.length > 0 ? removeFields : undefined,
    }),
  );
}

export async function deleteTrafficMirrorSession(
  client: EC2Client,
  sessionId: string,
): Promise<void> {
  await client.send(new DeleteTrafficMirrorSessionCommand({ TrafficMirrorSessionId: sessionId }));
}
