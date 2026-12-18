import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import { eventbridgePaths } from '../eventbridge-paths';
import {
  createEventBusSummary,
  createRuleSummary,
  EVENTBRIDGE_API_PATH,
  eventBusApiPath,
} from '../eventbridge-test-data';

describe('EventBridgeDashboardPage', () => {
  it('should count the resources and link to their lists', async () => {
    // Arrange
    mockApi({
      [`${EVENTBRIDGE_API_PATH}/buses`]: { body: { eventBuses: [createEventBusSummary()] } },
      [`${eventBusApiPath('default')}/rules`]: {
        body: { rules: [createRuleSummary(), createRuleSummary({ name: 'second' })] },
      },
      [`${EVENTBRIDGE_API_PATH}/pipes`]: { body: { pipes: [] } },
      [`${EVENTBRIDGE_API_PATH}/schedules`]: { body: { schedules: [] } },
    });

    // Act
    renderApp(eventbridgePaths.dashboard);

    // Assert
    expect(await screen.findByRole('link', { name: 'Event buses: 1' })).toHaveAttribute(
      'href',
      eventbridgePaths.eventBuses,
    );
    expect(
      await screen.findByRole('link', { name: 'Rules on the default event bus: 2' }),
    ).toHaveAttribute('href', eventbridgePaths.rules);
    expect(await screen.findByRole('link', { name: 'Pipes: 0' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Schedules: 0' })).toBeInTheDocument();
  });
});
