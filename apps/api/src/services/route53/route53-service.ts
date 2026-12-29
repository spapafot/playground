import {
  type HostedZone,
  paginateListHostedZones,
  type Route53Client,
} from '@aws-sdk/client-route-53';

export interface HostedZoneDto {
  /** Without the "/hostedzone/" that Route 53 puts in front. */
  id: string;
  /** Without the dot at its end. */
  name: string;
  isPrivate: boolean;
  recordCount: number;
  description: string | null;
}

const ID_PREFIX = '/hostedzone/';

export function toHostedZone(zone: HostedZone): HostedZoneDto {
  return {
    id: (zone.Id ?? '').replace(ID_PREFIX, ''),
    name: (zone.Name ?? '').replace(/\.$/, ''),
    isPrivate: zone.Config?.PrivateZone ?? false,
    recordCount: zone.ResourceRecordSetCount ?? 0,
    description: zone.Config?.Comment || null,
  };
}

export function createRoute53Service(getClient: () => Route53Client) {
  async function listHostedZones(): Promise<HostedZoneDto[]> {
    const zones: HostedZoneDto[] = [];
    for await (const page of paginateListHostedZones({ client: getClient() }, {})) {
      zones.push(...(page.HostedZones ?? []).map(toHostedZone));
    }
    return zones;
  }

  async function countHostedZones(): Promise<number> {
    return (await listHostedZones()).length;
  }

  return { listHostedZones, countHostedZones };
}

export type Route53Service = ReturnType<typeof createRoute53Service>;
