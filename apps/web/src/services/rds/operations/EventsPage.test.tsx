import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import { API, createEvent } from './operations-test-data';

describe('Events', () => {
  it('should list the events newest first with the captured columns', async () => {
    // Arrange
    mockApi({
      [API.events]: {
        body: {
          events: [
            createEvent('lc-old', 'DB instance created', '2026-11-21T07:00:00.000Z'),
            createEvent('lc-new', 'DB cluster created', '2026-11-21T08:00:00.000Z', {
              sourceType: 'db-cluster',
            }),
          ],
        },
      },
    });

    // Act
    renderApp('/rds/events');

    // Assert
    expect(await screen.findByRole('link', { name: 'lc-new' })).toHaveAttribute(
      'href',
      '/rds/databases/clusters/lc-new',
    );
    expect(screen.getByRole('heading', { level: 1, name: /Events/ })).toHaveTextContent('(2)');
    for (const header of ['Source', 'Type', 'Time', 'Message']) {
      expect(screen.getByRole('columnheader', { name: new RegExp(header) })).toBeInTheDocument();
    }
    const [, firstRow, secondRow] = screen.getAllByRole('row');
    expect(firstRow).toHaveTextContent('lc-new');
    expect(within(firstRow as HTMLElement).getByText('Clusters')).toBeInTheDocument();
    expect(secondRow).toHaveTextContent('Instances');
    expect(screen.getByPlaceholderText('Filter by event')).toBeInTheDocument();
  });

  it('should not link a source that no longer exists', async () => {
    mockApi({
      [API.events]: {
        body: {
          events: [
            createEvent('lc-gone', 'DB instance deleted', '2026-11-21T07:00:00.000Z', {
              sourceExists: false,
            }),
          ],
        },
      },
    });

    renderApp('/rds/events');

    expect(await screen.findByText('lc-gone')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'lc-gone' })).not.toBeInTheDocument();
  });

  it('should show the console empty state', async () => {
    mockApi({ [API.events]: { body: { events: [] } } });

    renderApp('/rds/events');

    expect(await screen.findByText('No event found')).toBeInTheDocument();
  });
});
