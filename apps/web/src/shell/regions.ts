interface RegionLocation {
  /** Group heading of the console's Region menu, for example "United States". */
  geography: string;
  /** Location inside the group, for example "N. Virginia". */
  location: string;
}

/** The emulator runs in one Region; only its name is needed. */
const REGION_LOCATIONS: Readonly<Record<string, RegionLocation>> = {
  'us-east-1': { geography: 'United States', location: 'N. Virginia' },
};

export function findRegionLocation(regionCode: string): RegionLocation | null {
  return REGION_LOCATIONS[regionCode] ?? null;
}

/** The console's Region label, for example "United States (N. Virginia)"; unknown codes as is. */
export function formatRegionName(regionCode: string): string {
  const region = findRegionLocation(regionCode);
  return region ? `${region.geography} (${region.location})` : regionCode;
}
