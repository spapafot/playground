import { screen, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';

import { recordServiceVisit } from '../pages/dashboard/recently-visited';
import { serviceRegistry } from '../services/registry';
import { mockApi, renderApp } from '../test/test-utils';
import { readFavoriteServiceIds, setFavoriteService } from './favorite-services';

const queueApi = { '/api/sqs/queues': { body: { queues: [] } } };

/** Opens the menu and, unless it is the default one, a section of it. */
async function openMenu(user: UserEvent, section?: string) {
  await user.click(await screen.findByRole('button', { name: 'Services' }));
  const menu = within(screen.getByRole('navigation', { name: 'Services' }));
  if (section) {
    await user.click(menu.getByRole('button', { name: section }));
  }
  return menu;
}

function getServiceNames(list: HTMLElement): (string | null | undefined)[] {
  return within(list)
    .getAllByRole('link')
    .map((link) => link.querySelector('.playground-services-menu-name')?.textContent);
}

describe('ServicesMenu', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('should open on the recently visited services, most recent first', async () => {
    // Arrange
    const user = userEvent.setup();
    recordServiceVisit('s3');
    recordServiceVisit('lambda');
    mockApi(queueApi);
    renderApp('/sqs/queues');

    // Act
    const menu = await openMenu(user);

    // Assert
    expect(getServiceNames(menu.getByRole('list', { name: 'Recently visited' }))).toEqual([
      'Simple Queue Service',
      'Lambda',
      'S3',
    ]);
    expect(menu.getByRole('button', { name: 'Recently visited' })).toHaveAttribute(
      'aria-current',
      'true',
    );
  });

  it('should say so when no service was visited yet', async () => {
    const user = userEvent.setup();
    mockApi({});
    renderApp('/');

    const menu = await openMenu(user);

    expect(menu.getByText(/No recently visited services/)).toBeInTheDocument();
  });

  it('should open a registered service and close', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(queueApi);
    renderApp('/');
    const menu = await openMenu(user, 'All services');

    // Act
    await user.click(menu.getByRole('link', { name: /Simple Queue Service/ }));

    // Assert
    expect(await screen.findByText('No queues')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Services' })).not.toBeInTheDocument();
  });

  it('should list every registered service with its description under All services', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({});
    renderApp('/');

    // Act
    const menu = await openMenu(user, 'All services');

    // Assert
    const list = within(menu.getByRole('list', { name: 'All services' }));
    for (const service of serviceRegistry) {
      expect(list.getByText(service.description)).toBeInTheDocument();
    }
  });

  it('should list only the services of a category when the category is selected', async () => {
    // Arrange
    const user = userEvent.setup();
    const category = 'Application Integration';
    mockApi({});
    renderApp('/');

    // Act
    const menu = await openMenu(user, category);

    // Assert
    const expectedNames = serviceRegistry
      .filter((service) => service.category === category)
      .map((service) => service.documentTitleName);
    expect(getServiceNames(menu.getByRole('list', { name: category }))).toEqual(expectedNames);
  });

  it('should open on Recently visited again after another section was shown', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({});
    renderApp('/');
    const menu = await openMenu(user, 'All services');
    await user.click(menu.getByRole('button', { name: 'Close services menu' }));
    expect(screen.queryByRole('navigation', { name: 'Services' })).not.toBeInTheDocument();

    // Act
    const reopenedMenu = await openMenu(user);

    // Assert
    expect(reopenedMenu.getByText(/No recently visited services/)).toBeInTheDocument();
  });

  describe('focus', () => {
    it.each([
      ['Escape', async (user: UserEvent) => user.keyboard('{Escape}')],
      [
        'the close button',
        async (user: UserEvent) =>
          user.click(screen.getByRole('button', { name: 'Close services menu' })),
      ],
      [
        'a followed link',
        async (user: UserEvent) =>
          user.click(
            within(screen.getByRole('list', { name: 'All services' })).getByRole('link', {
              name: /Simple Queue Service/,
            }),
          ),
      ],
    ])('should go back to the Services button after %s', async (_name, closeMenu) => {
      // Arrange
      const user = userEvent.setup();
      mockApi(queueApi);
      renderApp('/');
      await openMenu(user, 'All services');

      // Act
      await closeMenu(user);

      // Assert
      expect(screen.queryByRole('navigation', { name: 'Services' })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Services' })).toHaveFocus();
    });

    it('should stay where the user went when Escape is pressed outside the menu', async () => {
      const user = userEvent.setup();
      mockApi({});
      renderApp('/');
      await openMenu(user);
      const search = screen.getByRole('combobox', { name: 'Search services and features' });
      search.focus();

      await user.keyboard('{Escape}');

      expect(search).toHaveFocus();
    });
  });

  describe('favorites', () => {
    it('should say how to add a favorite while there is none', async () => {
      const user = userEvent.setup();
      mockApi({});
      renderApp('/');

      const menu = await openMenu(user, 'Favorites');

      expect(menu.getByText(/No favorites/)).toBeInTheDocument();
    });

    it('should list a starred service and keep it after a reload', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({});
      const { unmount } = renderApp('/');
      const menu = await openMenu(user, 'All services');

      // Act
      await user.click(menu.getByRole('button', { name: 'Add "DynamoDB" to favorites' }));
      await user.click(menu.getByRole('button', { name: 'Add "S3" to favorites' }));
      unmount();
      renderApp('/');
      const reloadedMenu = await openMenu(user, 'Favorites');

      // Assert
      expect(getServiceNames(reloadedMenu.getByRole('list', { name: 'Favorites' }))).toEqual([
        'DynamoDB',
        'S3',
      ]);
    });

    it('should take a service off the list and keep the focus in the menu', async () => {
      // Arrange
      const user = userEvent.setup();
      setFavoriteService('dynamodb', true);
      setFavoriteService('s3', true);
      mockApi({});
      renderApp('/');
      const menu = await openMenu(user, 'Favorites');

      // Act
      await user.click(menu.getByRole('button', { name: 'Remove "DynamoDB" from favorites' }));

      // Assert
      expect(getServiceNames(menu.getByRole('list', { name: 'Favorites' }))).toEqual(['S3']);
      expect(menu.getByRole('button', { name: 'Favorites' })).toHaveFocus();
    });

    it('should keep a favorite that another tab added while the menu was open', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({});
      renderApp('/');
      const menu = await openMenu(user, 'All services');
      setFavoriteService('lambda', true);

      // Act
      await user.click(menu.getByRole('button', { name: 'Add "S3" to favorites' }));

      // Assert
      expect(readFavoriteServiceIds()).toEqual(['lambda', 's3']);
    });

    it('should show a service once when the stored list names it twice', async () => {
      const user = userEvent.setup();
      window.localStorage.setItem('playground.favoriteServices', '["s3","s3","lambda"]');
      mockApi({});
      renderApp('/');

      const menu = await openMenu(user, 'Favorites');

      expect(getServiceNames(menu.getByRole('list', { name: 'Favorites' }))).toEqual([
        'S3',
        'Lambda',
      ]);
    });

    it('should skip a stored service that no longer exists', async () => {
      const user = userEvent.setup();
      setFavoriteService('retired-service', true);
      mockApi({});
      renderApp('/');

      const menu = await openMenu(user, 'Favorites');

      expect(menu.getByText(/No favorites/)).toBeInTheDocument();
    });
  });
});
