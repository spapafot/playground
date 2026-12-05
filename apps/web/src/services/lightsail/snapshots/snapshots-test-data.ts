// Fixtures for the Snapshots and Exports page tests, shaped like the emulator's export records.
import type { ExportRecordSummary } from './snapshots-types';

export const EXPORTS_API = '/api/lightsail/exports';

export function testExportRecord(
  overrides: Partial<ExportRecordSummary> = {},
): ExportRecordSummary {
  return {
    name: 'ExportSnapshot-02810948-be26-7b26-8daf-a88f6f8a07f7',
    arn: 'arn:aws:lightsail:us-east-1:000000000000:ExportSnapshotRecord/02810948-be26-7b26-8daf-a88f6f8a07f7',
    createdAt: '2026-11-21T12:53:56.323Z',
    location: { regionName: 'us-east-1', availabilityZone: 'us-east-1a' },
    state: 'Succeeded',
    sourceType: 'DiskSnapshot',
    sourceName: 'lc-ls-disk-1-snap',
    sourceArn: 'arn:aws:lightsail:us-east-1:000000000000:DiskSnapshot/40abc16d',
    sourceCreatedAt: '2026-11-21T12:53:55.603Z',
    fromResourceName: 'lc-ls-disk-1',
    sizeInGb: 8,
    fromBundleId: null,
    fromBlueprintId: null,
    destinationId: 'vol-398db8d4e19fce643',
    destinationService: 'ec2',
    ...overrides,
  };
}
