import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import { openSelect } from '../groups/groups-test-data';
import { API, createAccountRecommendation } from './operations-test-data';

const A_YEAR_AGO = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString();

const RECOMMENDATIONS = [
  createAccountRecommendation('rec-low'),
  createAccountRecommendation('rec-high', {
    severity: 'high',
    typeId: 'publicly-accessible',
    typeDetection: 'The resource is publicly accessible.',
    typeRecommendation: 'Make the resource private.',
    reason: 'PubliclyAccessible is true.',
    category: 'security',
    resource: { kind: 'cluster', id: 'lc-cluster' },
  }),
  createAccountRecommendation('rec-dismissed', {
    status: 'dismissed',
    typeDetection: 'A dismissed finding.',
  }),
];

describe('Recommendations', () => {
  it('should list the active recommendations, the most severe first', async () => {
    // Arrange
    mockApi({ [API.recommendations]: { body: { recommendations: RECOMMENDATIONS } } });

    // Act
    renderApp('/rds/recommendations');

    // Assert
    expect(await screen.findByText('The resource is publicly accessible.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /Recommendations/ })).toHaveTextContent(
      '(2)',
    );
    const [, firstRow, secondRow] = screen.getAllByRole('row');
    expect(within(firstRow as HTMLElement).getByText('High')).toBeInTheDocument();
    expect(
      within(firstRow as HTMLElement).getByRole('link', { name: 'lc-cluster' }),
    ).toHaveAttribute('href', '/rds/databases/clusters/lc-cluster');
    expect(within(secondRow as HTMLElement).getByText('Low')).toBeInTheDocument();
    expect(screen.queryByText('A dismissed finding.')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Apply/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Dismiss' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View details' })).toBeDisabled();
  });

  it('should count the active recommendations in the side navigation', async () => {
    mockApi({
      [API.recommendations]: {
        body: {
          recommendations: [
            createAccountRecommendation('a'),
            createAccountRecommendation('b'),
            createAccountRecommendation('c', { status: 'dismissed' }),
          ],
        },
      },
    });

    renderApp('/rds/events');

    const navigation = within(
      await screen.findByRole('navigation', { name: 'Service navigation' }),
    );
    const item = navigation.getByRole('link', { name: 'Recommendations' }).closest('li');
    await waitFor(() => expect(item).toHaveTextContent('Recommendations2'));
  });

  it('should open the selected recommendation in the split panel', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [API.recommendations]: { body: { recommendations: RECOMMENDATIONS } } });
    renderApp('/rds/recommendations');
    await user.click(
      await screen.findByRole('checkbox', { name: /Select The resource is publicly accessible/ }),
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'View details' }));

    // Assert
    expect(await screen.findByText('PubliclyAccessible is true.')).toBeInTheDocument();
    expect(screen.getByText('Recommended actions')).toBeInTheDocument();
  });

  it('should list every status when Status is All', async () => {
    const user = userEvent.setup();
    mockApi({ [API.recommendations]: { body: { recommendations: RECOMMENDATIONS } } });
    renderApp('/rds/recommendations');
    await screen.findByText('The resource is publicly accessible.');

    await user.click((await openSelect(user, /Status/)).getByRole('option', { name: 'All' }));

    expect(await screen.findByText('A dismissed finding.')).toBeInTheDocument();
  });

  it('should offer View all recommendations when none is active in the time range', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [API.recommendations]: {
        body: {
          recommendations: [
            createAccountRecommendation('rec-old', {
              typeDetection: 'An old finding.',
              updatedTime: A_YEAR_AGO,
            }),
          ],
        },
      },
    });
    renderApp('/rds/recommendations');
    expect(await screen.findByText('No active recommendations')).toBeInTheDocument();
    expect(
      screen.getByText('There are no active recommendations for the given time range.'),
    ).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'View all recommendations' }));

    // Assert
    expect(await screen.findByText('An old finding.')).toBeInTheDocument();
  });
});
