import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import type { DataStream } from '../kinesis-types';

const SAMPLE: DataStream = {
  name: 'orders',
  arn: 'arn:aws:kinesis:us-east-1:000000000000:stream/orders',
  status: 'ACTIVE',
  capacityMode: 'ON_DEMAND',
};

describe('DataStreamsPage', () => {
  it('should list what the API answers', async () => {
    // Arrange
    mockApi({ '/api/kinesis/streams': { body: { streams: [SAMPLE] } } });

    // Act
    renderApp('/kinesis');

    // Assert
    expect(await screen.findByRole('rowheader', { name: 'orders' })).toBeInTheDocument();
  });

  it('should say so when there is nothing', async () => {
    // Arrange
    mockApi({ '/api/kinesis/streams': { body: { streams: [] } } });

    // Act
    renderApp('/kinesis/data-streams');

    // Assert
    expect(await screen.findByText('No data streams')).toBeInTheDocument();
  });
});
