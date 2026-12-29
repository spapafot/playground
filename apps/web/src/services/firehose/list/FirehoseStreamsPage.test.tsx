import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import type { FirehoseStream } from '../firehose-types';

const SAMPLE: FirehoseStream = { name: 'orders-to-s3' };

describe('FirehoseStreamsPage', () => {
  it('should list what the API answers', async () => {
    // Arrange
    mockApi({ '/api/firehose/streams': { body: { streams: [SAMPLE] } } });

    // Act
    renderApp('/firehose');

    // Assert
    expect(await screen.findByRole('rowheader', { name: 'orders-to-s3' })).toBeInTheDocument();
  });

  it('should say so when there is nothing', async () => {
    // Arrange
    mockApi({ '/api/firehose/streams': { body: { streams: [] } } });

    // Act
    renderApp('/firehose/streams');

    // Assert
    expect(await screen.findByText('No Firehose streams')).toBeInTheDocument();
  });
});
