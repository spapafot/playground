import {
  type ExportSnapshotRecord,
  ExportSnapshotCommand,
  GetExportSnapshotRecordsCommand,
  LightsailClient,
} from '@aws-sdk/client-lightsail';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  callRoute,
  createTestLightsailContext,
  lightsailError,
  withApiErrors,
} from '../lightsail-test-context.js';
import { toExportRecordSummary } from './exports-service.js';
import { createSnapshotsRoutes } from './routes.js';

const lightsailMock = mockClient(LightsailClient);

const INSTANCE_EXPORT: ExportSnapshotRecord = {
  name: 'ExportSnapshot-6d89fdf0',
  arn: 'arn:aws:lightsail:us-east-1:000000000000:ExportSnapshotRecord/6d89fdf0',
  createdAt: new Date('2026-11-21T12:53:56.320Z'),
  location: { availabilityZone: 'us-east-1a', regionName: 'us-east-1' },
  state: 'Succeeded',
  sourceInfo: {
    resourceType: 'InstanceSnapshot',
    createdAt: new Date('2026-11-21T12:53:54.356Z'),
    name: 'lc-ls-snap-instance',
    arn: 'arn:aws:lightsail:us-east-1:000000000000:InstanceSnapshot/8f773263',
    fromResourceName: 'lc-ls-snap-web',
    instanceSnapshotInfo: {
      fromBundleId: 'micro_3_0',
      fromBlueprintId: 'nginx',
      fromDiskInfo: [
        { path: '/dev/xvdf', sizeInGb: 8, isSystemDisk: false },
        { path: '/dev/xvda', sizeInGb: 40, isSystemDisk: true },
      ],
    },
  },
  destinationInfo: { id: 'ami-3d90e28498297d7e3', service: 'ec2' },
};

const DISK_EXPORT: ExportSnapshotRecord = {
  name: 'ExportSnapshot-02810948',
  createdAt: new Date('2026-11-21T12:53:56.323Z'),
  state: 'Started',
  sourceInfo: {
    resourceType: 'DiskSnapshot',
    name: 'lc-ls-snap-disk',
    fromResourceName: 'lc-ls-snap-data',
    diskSnapshotInfo: { sizeInGb: 8 },
  },
  destinationInfo: { id: 'vol-398db8d4e19fce643', service: 'ec2' },
};

function routes() {
  return withApiErrors(createSnapshotsRoutes(createTestLightsailContext()));
}

describe('toExportRecordSummary', () => {
  it('should take the system disk size and the EC2 image of an instance snapshot export', () => {
    expect(toExportRecordSummary(INSTANCE_EXPORT, 'us-east-1')).toEqual({
      name: 'ExportSnapshot-6d89fdf0',
      arn: INSTANCE_EXPORT.arn,
      createdAt: '2026-11-21T12:53:56.320Z',
      location: { availabilityZone: 'us-east-1a', regionName: 'us-east-1' },
      state: 'Succeeded',
      sourceType: 'InstanceSnapshot',
      sourceName: 'lc-ls-snap-instance',
      sourceArn: INSTANCE_EXPORT.sourceInfo?.arn,
      sourceCreatedAt: '2026-11-21T12:53:54.356Z',
      fromResourceName: 'lc-ls-snap-web',
      sizeInGb: 40,
      fromBundleId: 'micro_3_0',
      fromBlueprintId: 'nginx',
      destinationId: 'ami-3d90e28498297d7e3',
      destinationService: 'ec2',
    });
  });

  it('should take the disk snapshot size and fall back to the Region', () => {
    expect(toExportRecordSummary(DISK_EXPORT, 'us-east-1')).toMatchObject({
      location: { regionName: 'us-east-1', availabilityZone: 'all' },
      sourceType: 'DiskSnapshot',
      sizeInGb: 8,
      fromBundleId: null,
      destinationId: 'vol-398db8d4e19fce643',
    });
  });
});

describe('Lightsail snapshots routes', () => {
  beforeEach(() => {
    lightsailMock.reset();
    lightsailMock
      .on(GetExportSnapshotRecordsCommand)
      .resolves({ exportSnapshotRecords: [INSTANCE_EXPORT, DISK_EXPORT] });
  });

  it('should list the export records newest first', async () => {
    // Act
    const response = await callRoute(routes(), '/exports');

    // Assert
    expect(response.status).toBe(200);
    const records = (response.body?.exportRecords ?? []) as { name: string }[];
    expect(records.map((record) => record.name)).toEqual([
      'ExportSnapshot-02810948',
      'ExportSnapshot-6d89fdf0',
    ]);
  });

  it('should export a snapshot and answer 201 with its record', async () => {
    // Arrange
    lightsailMock.on(ExportSnapshotCommand).resolves({});

    // Act
    const response = await callRoute(routes(), '/snapshots/lc-ls-snap-disk/export', 'POST');

    // Assert
    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      exportRecord: { name: 'ExportSnapshot-02810948', state: 'Started' },
    });
    expect(lightsailMock.commandCalls(ExportSnapshotCommand)[0]?.args[0].input).toEqual({
      sourceSnapshotName: 'lc-ls-snap-disk',
    });
  });

  it('should answer 404 for a snapshot that does not exist', async () => {
    // Arrange
    lightsailMock
      .on(ExportSnapshotCommand)
      .rejects(lightsailError('NotFoundException', 'The snapshot does not exist: missing'));

    // Act
    const response = await callRoute(routes(), '/snapshots/missing/export', 'POST');

    // Assert
    expect(response.status).toBe(404);
  });
});
