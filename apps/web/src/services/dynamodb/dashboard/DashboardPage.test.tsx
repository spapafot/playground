import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import { createAlarm } from '../../cloudwatch/cloudwatch-test-data';
import { createBackup, createTableSummary, TABLES_API_PATH } from '../dynamodb-test-data';

/** The Alarms container: the nearest ancestor of its heading that holds the state counts. */
function getAlarmsContainer(): HTMLElement {
  let element: HTMLElement | null = screen.getByRole('heading', { level: 2, name: /^Alarms/ });
  while (element && !within(element).queryByText('In alarm')) {
    element = element.parentElement;
  }
  if (!element) {
    throw new Error('No Alarms container');
  }
  return element;
}

describe('DashboardPage', () => {
  it('should count the DynamoDB resources and alarms', async () => {
    // Arrange
    mockApi({
      [`GET ${TABLES_API_PATH}`]: {
        body: { tables: [createTableSummary(), createTableSummary({ name: 'users' })] },
      },
      'GET /api/dynamodb/backups': { body: { backups: [createBackup('nightly')] } },
      'GET /api/dynamodb/exports': { body: { exports: [] } },
      'GET /api/dynamodb/imports': { body: { imports: [] } },
      'GET /api/dynamodb/bulk-operations': { body: { operations: [] } },
      'GET /api/cloudwatch/alarms': {
        body: {
          alarms: [
            createAlarm('reads', { namespace: 'AWS/DynamoDB', state: 'ALARM' }),
            createAlarm('latency', { state: 'ALARM' }),
          ],
        },
      },
    });

    // Act
    renderApp('/dynamodb/dashboard');

    // Assert
    expect(await screen.findByRole('link', { name: 'Tables: 2' })).toHaveAttribute(
      'href',
      '/dynamodb/tables',
    );
    expect(await screen.findByRole('link', { name: 'Backups: 1' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Exports to S3: 0' })).toBeInTheDocument();
    // Only the DynamoDB alarm counts, the other namespace is left out
    const alarms = getAlarmsContainer();
    expect(await within(alarms).findByText('1')).toBeInTheDocument();
    expect(within(alarms).getAllByText('0')).toHaveLength(2);
  });

  it('should list Dashboard and Tables in one side navigation group, without a divider', async () => {
    // Arrange
    mockApi({
      [`GET ${TABLES_API_PATH}`]: { body: { tables: [] } },
      'GET /api/dynamodb/backups': { body: { backups: [] } },
      'GET /api/dynamodb/exports': { body: { exports: [] } },
      'GET /api/dynamodb/imports': { body: { imports: [] } },
      'GET /api/dynamodb/bulk-operations': { body: { operations: [] } },
      'GET /api/cloudwatch/alarms': { body: { alarms: [] } },
    });

    // Act
    renderApp('/dynamodb/dashboard');

    // Assert
    const navigation = await screen.findByRole('navigation', { name: 'Service navigation' });
    const dashboardGroup = within(navigation)
      .getByRole('link', { name: 'Dashboard' })
      .closest('ul');
    expect(within(dashboardGroup!).getByRole('link', { name: 'Tables' })).toBeInTheDocument();
    expect(within(navigation).queryAllByRole('separator')).toHaveLength(0);
  });
});
