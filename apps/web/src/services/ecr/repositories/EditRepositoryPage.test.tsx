import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createRepository, repositoryApiUrl } from '../ecr-test-data';

const repository = createRepository('web', {
  tagMutability: 'IMMUTABLE',
  tagMutabilityExclusions: ['latest'],
});

describe('EditRepositoryPage', () => {
  it('should start from the current settings and save the changed mutability', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [repositoryApiUrl('web')]: { body: { repository } },
      [`PATCH ${repositoryApiUrl('web')}`]: { status: 204 },
      [repositoryApiUrl('web', '/policy')]: { body: { policy: null } },
      [repositoryApiUrl('web', '/tags')]: { body: { tags: {} } },
    });
    renderApp('/ecr/private-registry/repositories/web/edit');
    expect(await screen.findByRole('radio', { name: /^Immutable/ })).toBeChecked();
    expect(screen.getByText('latest')).toBeInTheDocument();
    expect(screen.getByText('AES-256')).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('radio', { name: /^Mutable/ }));
    await user.click(screen.getByRole('button', { name: 'Remove filter latest' }));
    await user.click(screen.getByRole('checkbox', { name: /Scan on push$/ }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText('Successfully updated private repository, web.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', repositoryApiUrl('web'))).toEqual([
      { tagMutability: 'MUTABLE', exclusionFilters: [], scanOnPush: true },
    ]);
  });

  it('should show the not found state for a missing repository', async () => {
    // Arrange
    mockApi({});

    // Act
    renderApp('/ecr/private-registry/repositories/gone/edit');

    // Assert
    expect(await screen.findByText('Repository not found')).toBeInTheDocument();
  });
});
