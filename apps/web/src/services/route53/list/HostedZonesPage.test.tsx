import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import type { HostedZone } from '../route53-types';

const SAMPLE: HostedZone = {
  id: 'Z0000000000000000001',
  name: 'shop.test',
  isPrivate: false,
  recordCount: 2,
  description: null,
};

describe('HostedZonesPage', () => {
  it('should list what the API answers', async () => {
    // Arrange
    mockApi({ '/api/route53/hosted-zones': { body: { hostedZones: [SAMPLE] } } });

    // Act
    renderApp('/route53');

    // Assert
    expect(await screen.findByRole('rowheader', { name: 'shop.test' })).toBeInTheDocument();
  });

  it('should say so when there is nothing', async () => {
    // Arrange
    mockApi({ '/api/route53/hosted-zones': { body: { hostedZones: [] } } });

    // Act
    renderApp('/route53/hosted-zones');

    // Assert
    expect(await screen.findByText('No hosted zones')).toBeInTheDocument();
  });
});
