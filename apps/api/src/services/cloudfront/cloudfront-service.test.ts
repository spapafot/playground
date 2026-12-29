import {
  CloudFrontClient,
  type DistributionSummary,
  ListDistributionsCommand,
} from '@aws-sdk/client-cloudfront';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createCloudFrontService } from './cloudfront-service.js';

const cloudFrontMock = mockClient(CloudFrontClient);
const service = createCloudFrontService(() => new CloudFrontClient({}));

beforeEach(() => {
  cloudFrontMock.reset();
});

describe('listDistributions', () => {
  it('should read every page, also one without items', async () => {
    // Arrange
    cloudFrontMock
      .on(ListDistributionsCommand, { Marker: undefined })
      .resolves({
        DistributionList: {
          Items: [
            {
              Id: 'E1',
              ARN: 'arn:e1',
              DomainName: '127.0.0.1:9300',
              Comment: '',
              Status: 'Deployed',
              Enabled: true,
            } as DistributionSummary,
          ],
          IsTruncated: true,
          NextMarker: 'E1',
          Marker: '',
          MaxItems: 1,
          Quantity: 1,
        },
      })
      .on(ListDistributionsCommand, { Marker: 'E1' })
      .resolves({
        // CloudFront leaves Items out of an empty page
        DistributionList: { IsTruncated: false, Marker: 'E1', MaxItems: 1, Quantity: 0 },
      });

    // Act
    const distributions = await service.listDistributions();

    // Assert
    expect(distributions).toEqual([
      {
        id: 'E1',
        arn: 'arn:e1',
        domainName: '127.0.0.1:9300',
        description: null,
        status: 'Deployed',
        isEnabled: true,
      },
    ]);
  });
});
