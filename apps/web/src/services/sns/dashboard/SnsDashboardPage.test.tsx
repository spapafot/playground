import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import { snsPaths } from '../sns-paths';
import { createSubscriptionSummary, createTopicSummary } from '../sns-test-data';

describe('SnsDashboardPage', () => {
  it('should count the topics, applications and subscriptions and link to them', async () => {
    // Arrange
    mockApi({
      '/api/sns/topics': {
        body: { topics: [createTopicSummary('orders'), createTopicSummary('alerts')] },
      },
      '/api/sns/platform-applications': { body: { platformApplications: [] } },
      '/api/sns/subscriptions': { body: { subscriptions: [createSubscriptionSummary()] } },
    });

    // Act
    renderApp(snsPaths.dashboard);

    // Assert
    expect(await screen.findByRole('link', { name: 'Topics: 2' })).toHaveAttribute(
      'href',
      snsPaths.topics,
    );
    expect(screen.getByRole('link', { name: 'Platform applications: 0' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Subscriptions: 1' })).toBeInTheDocument();
  });
});
