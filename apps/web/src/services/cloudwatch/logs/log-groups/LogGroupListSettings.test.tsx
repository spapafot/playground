import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../../test/test-utils';
import {
  createSettingsSummary,
  logSettingsApiUrls,
} from '../log-group/settings/log-settings-test-data';
import { createLogGroupSummary, LAMBDA_GROUP_NAME, logsApiUrls } from '../logs-test-data';

const LIST_PATH = '/cloudwatch/log-groups';
const ORDERS_GROUP = '/lc-logs/Orders';

function mockList() {
  return mockApi({
    [logsApiUrls.logGroups]: {
      body: {
        logGroups: [
          createLogGroupSummary(LAMBDA_GROUP_NAME, { storedBytes: 1024 }),
          createLogGroupSummary(ORDERS_GROUP, { storedBytes: 1024, metricFilterCount: 2 }),
        ],
      },
    },
    [logSettingsApiUrls.summaries]: {
      body: {
        logGroupSettings: [
          createSettingsSummary(LAMBDA_GROUP_NAME),
          createSettingsSummary(ORDERS_GROUP, {
            dataProtectionStatus: 'ACTIVATED',
            anomalyDetectorCount: 1,
            subscriptionFilterCount: 3,
            contributorInsightsRuleCount: 4,
            sensitiveDataCount: 12,
            accountRetentionPolicy: 'keep-a-year',
          }),
        ],
      },
    },
    [logSettingsApiUrls.dataSources]: {
      body: { dataSources: [{ name: 'Unknown', type: 'Unknown', format: null, logGroupCount: 2 }] },
    },
  });
}

function rowOf(name: string): HTMLElement {
  const row = screen.getByRole('link', { name }).closest('tr');
  if (!row) throw new Error(`No row for ${name}`);
  return row;
}

/** Turns on columns the table hides by default, as a user does in Preferences. */
async function showColumns(user: ReturnType<typeof userEvent.setup>, labels: string[]) {
  await user.click(screen.getByRole('button', { name: 'Preferences' }));
  const dialog = await screen.findByRole('dialog', { name: 'Preferences' });
  for (const label of labels) {
    await user.click(within(dialog).getByRole('checkbox', { name: label }));
  }
  await user.click(within(dialog).getByRole('button', { name: 'Confirm' }));
}

describe('LogGroupListPage settings', () => {
  it('should show the settings columns of each group', async () => {
    // Arrange
    const user = userEvent.setup();
    mockList();
    renderApp(LIST_PATH);
    await screen.findByRole('link', { name: '1 detector' });
    expect(screen.queryByText('keep-a-year')).not.toBeInTheDocument();

    // Act
    await showColumns(user, [
      'Sensitive data count',
      'Account retention policy',
      'Contributor Insights',
    ]);

    // Assert
    expect(await screen.findByText('keep-a-year')).toBeInTheDocument();
    const orders = within(rowOf(ORDERS_GROUP));
    expect(orders.getByRole('link', { name: '1 detector' })).toBeInTheDocument();
    expect(orders.getByText('12')).toBeInTheDocument();
    expect(orders.getByText('3')).toBeInTheDocument();
    expect(orders.getByText('4')).toBeInTheDocument();
    expect(within(rowOf(LAMBDA_GROUP_NAME)).getByRole('link', { name: 'Configure' })).toBeVisible();
  });

  it('should narrow the list with the data protection filter', async () => {
    // Arrange
    const user = userEvent.setup();
    mockList();

    // Act
    renderApp(LIST_PATH);
    await screen.findByRole('link', { name: '1 detector' });
    await user.click(screen.getByRole('button', { name: 'Filters' }));
    await user.click(screen.getByRole('button', { name: /Data protection filter/ }));
    await user.click(screen.getByRole('option', { name: 'On' }));

    // Assert
    expect(screen.queryByRole('link', { name: LAMBDA_GROUP_NAME })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: ORDERS_GROUP })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filters (1)' })).toBeInTheDocument();
  });

  it('should list the data sources and sum up the groups', async () => {
    // Arrange
    const user = userEvent.setup();
    mockList();

    // Act
    renderApp(LIST_PATH);
    await user.click(await screen.findByRole('tab', { name: 'Data sources - new' }));

    // Assert
    expect(await screen.findAllByText('Unknown')).toHaveLength(2);
    await user.click(screen.getByRole('tab', { name: 'Summary' }));
    expect(await screen.findByText('2.00 KB')).toBeInTheDocument();
    expect(
      screen.getByText('Data protection on').closest('dt')?.nextElementSibling,
    ).toHaveTextContent('1');
  });
});
