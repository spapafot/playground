import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import type { Distribution } from '../cloudfront-types';

const SAMPLE: Distribution = {
  id: 'E0000000000001',
  arn: 'arn:aws:cloudfront::000000000000:distribution/E0000000000001',
  domainName: '127.0.0.1:9300',
  description: 'Shop',
  status: 'Deployed',
  isEnabled: true,
};

describe('DistributionsPage', () => {
  it('should list what the API answers', async () => {
    // Arrange
    mockApi({ '/api/cloudfront/distributions': { body: { distributions: [SAMPLE] } } });

    // Act
    renderApp('/cloudfront');

    // Assert
    expect(await screen.findByRole('rowheader', { name: 'E0000000000001' })).toBeInTheDocument();
  });

  it('should say so when there is nothing', async () => {
    // Arrange
    mockApi({ '/api/cloudfront/distributions': { body: { distributions: [] } } });

    // Act
    renderApp('/cloudfront/distributions');

    // Assert
    expect(await screen.findByText('No distributions')).toBeInTheDocument();
  });
});
