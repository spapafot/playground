import { Route53Client, ListHostedZonesCommand } from '@aws-sdk/client-route-53';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createRoute53Service } from './route53-service.js';

const route53Mock = mockClient(Route53Client);
const service = createRoute53Service(() => new Route53Client({}));

beforeEach(() => {
  route53Mock.reset();
});

describe('listHostedZones', () => {
  it('should read every page and drop the prefix of the ID and the dot of the name', async () => {
    // Arrange
    route53Mock
      .on(ListHostedZonesCommand, { Marker: undefined })
      .resolves({
        HostedZones: [
          {
            Id: '/hostedzone/Z1',
            Name: 'shop.test.',
            CallerReference: 'first',
            Config: { PrivateZone: false, Comment: '' },
            ResourceRecordSetCount: 2,
          },
        ],
        IsTruncated: true,
        NextMarker: 'Z2',
        Marker: undefined,
        MaxItems: 1,
      })
      .on(ListHostedZonesCommand, { Marker: 'Z2' })
      .resolves({
        HostedZones: [
          {
            Id: '/hostedzone/Z2',
            Name: 'shop.internal.',
            CallerReference: 'second',
            Config: { PrivateZone: true, Comment: 'Inside the VPC' },
            ResourceRecordSetCount: 3,
          },
        ],
        IsTruncated: false,
        Marker: 'Z2',
        MaxItems: 1,
      });

    // Act
    const hostedZones = await service.listHostedZones();

    // Assert
    expect(hostedZones).toEqual([
      { id: 'Z1', name: 'shop.test', isPrivate: false, recordCount: 2, description: null },
      {
        id: 'Z2',
        name: 'shop.internal',
        isPrivate: true,
        recordCount: 3,
        description: 'Inside the VPC',
      },
    ]);
  });
});
