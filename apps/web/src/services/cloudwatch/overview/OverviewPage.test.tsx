import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import {
  cloudwatchApiUrls,
  createAlarm,
  createDashboardDetail,
  createDashboardSummary,
} from '../cloudwatch-test-data';

describe('OverviewPage', () => {
  it('should be the CloudWatch home and show getting started without alarms or default dashboard', async () => {
    // Arrange
    mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [cloudwatchApiUrls.dashboards]: { body: { dashboards: [createDashboardSummary('other')] } },
    });

    // Act
    renderApp('/cloudwatch');

    // Assert
    expect(await screen.findByText('Get started with CloudWatch')).toBeInTheDocument();
    expect(
      screen.getByText(
        "You don't have any alarms, metrics or default dashboard. Once you set them up they will be displayed here.",
      ),
    ).toBeInTheDocument();
    for (const action of [
      'Create alarms',
      'Create a default dashboard',
      'View logs',
      'View events',
    ]) {
      expect(screen.getByRole('link', { name: action })).toBeInTheDocument();
    }
    expect(document.title).toBe('Overview | CloudWatch | us-east-1');
  });

  it('should offer the default dashboard name in the create dialog', async () => {
    const user = userEvent.setup();
    mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [cloudwatchApiUrls.dashboards]: { body: { dashboards: [] } },
    });
    renderApp('/cloudwatch/overview');

    await user.click(await screen.findByRole('link', { name: 'Create a default dashboard' }));

    expect(screen.getByRole('textbox', { name: 'Dashboard name' })).toHaveValue(
      'CloudWatch-Default',
    );
  });

  it('should summarize the alarms and show the CloudWatch-Default dashboard', async () => {
    // Arrange
    mockApi({
      [cloudwatchApiUrls.alarms]: {
        body: {
          alarms: [createAlarm('orders-latency', { state: 'ALARM' }), createAlarm('orders-errors')],
        },
      },
      [cloudwatchApiUrls.dashboards]: {
        body: { dashboards: [createDashboardSummary('CloudWatch-Default')] },
      },
      [cloudwatchApiUrls.dashboard('CloudWatch-Default')]: {
        body: {
          dashboard: createDashboardDetail('CloudWatch-Default', {
            widgets: [
              { type: 'text', width: 24, height: 2, properties: { markdown: 'On call: team' } },
            ],
          }),
        },
      },
    });

    // Act
    renderApp('/cloudwatch/overview');

    // Assert
    expect(await screen.findByRole('heading', { name: /Alarm summary/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'In alarm: 1 alarms' })).toHaveAttribute(
      'href',
      '/cloudwatch/alarms?state=ALARM',
    );
    expect(screen.getByRole('link', { name: 'orders-latency' })).toBeInTheDocument();
    expect(await screen.findByText('On call: team')).toBeInTheDocument();
    expect(screen.queryByText('Get started with CloudWatch')).not.toBeInTheDocument();
  });
});
