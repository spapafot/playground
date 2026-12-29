import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import { stackIdOf, stackSummary } from '../../cloudformation/cloudformation-test-data';

const APPLICATIONS_URL = `/api/cloudformation/stacks?resourceType=${encodeURIComponent('AWS::Lambda::Function')}`;

describe('ApplicationListPage', () => {
  it('should list the stacks with a function and lead to their resources', async () => {
    // Arrange
    mockApi({
      [APPLICATIONS_URL]: {
        body: {
          stacks: [
            stackSummary('orders', { description: 'Takes orders' }),
            stackSummary('images', { description: null }),
          ],
        },
      },
    });

    // Act
    renderApp('/lambda/applications');

    // Assert
    const table = await screen.findByRole('grid', { name: 'Applications' });
    const link = await within(table).findByRole('link', { name: 'orders' });
    expect(link).toHaveAttribute(
      'href',
      `/cloudformation/stacks/${encodeURIComponent(stackIdOf('orders'))}?tab=resources`,
    );
    expect(within(table).getByText('Takes orders')).toBeInTheDocument();
    const addresses = screen
      .getAllByRole('link', { name: 'Applications' })
      .map((own) => own.getAttribute('href'));
    expect(addresses).toContain('/lambda/applications');
  });

  it('should find an application by its description', async () => {
    mockApi({
      [APPLICATIONS_URL]: {
        body: {
          stacks: [stackSummary('orders', { description: 'Takes orders' }), stackSummary('images')],
        },
      },
    });
    renderApp('/lambda/applications');
    await screen.findByRole('link', { name: 'images' });

    await userEvent.type(
      screen.getByRole('searchbox', { name: 'Search applications' }),
      'takes orders',
    );

    expect(screen.getByRole('link', { name: 'orders' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'images' })).not.toBeInTheDocument();
  });

  it('should offer to create a stack when no stack has a function', async () => {
    mockApi({ [APPLICATIONS_URL]: { body: { stacks: [] } } });

    renderApp('/lambda/applications');

    expect(await screen.findByText('No applications')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Create stack' })).not.toHaveLength(0);
  });
});
