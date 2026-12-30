import {
  DescribeAvailabilityZonesCommand,
  DescribeRegionsCommand,
  type EC2Client,
} from '@aws-sdk/client-ec2';
import { Hono } from 'hono';

/** The places of AWS that a routing policy can name. */
export interface AwsLocations {
  regions: string[];
  availabilityZones: Array<{ zoneId: string; groupName: string }>;
  localZoneGroups: string[];
}

const AVAILABILITY_ZONE = 'availability-zone';
const LOCAL_ZONE = 'local-zone';

export async function readLocations(ec2: EC2Client): Promise<AwsLocations> {
  const [regions, zones] = await Promise.all([
    ec2.send(new DescribeRegionsCommand({ AllRegions: true })),
    ec2.send(new DescribeAvailabilityZonesCommand({ AllAvailabilityZones: true })),
  ]);
  const zonesOf = (type: string) =>
    (zones.AvailabilityZones ?? []).filter((zone) => zone.ZoneType === type);
  return {
    regions: (regions.Regions ?? []).map((region) => region.RegionName ?? '').sort(),
    availabilityZones: zonesOf(AVAILABILITY_ZONE).map((zone) => ({
      zoneId: zone.ZoneId ?? '',
      groupName: zone.GroupName ?? '',
    })),
    localZoneGroups: [...new Set(zonesOf(LOCAL_ZONE).map((zone) => zone.GroupName ?? ''))].sort(),
  };
}

export function createLocationRoutes(getClient: () => EC2Client) {
  return new Hono().get('/locations', async (context) =>
    context.json({ locations: await readLocations(getClient()) }),
  );
}
