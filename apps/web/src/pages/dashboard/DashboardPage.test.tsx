import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { disconnectedHealth, mockApi, renderApp } from '../../test/test-utils';
import { recordServiceVisit } from './recently-visited';

const LAYOUT_STORAGE_KEY = 'playground.consoleHomeLayout';

const servicesBody = {
  services: [
    { id: 's3', name: 'S3', resourceLabel: 'Buckets', resourceCount: 3 },
    { id: 'sqs', name: 'SQS', resourceLabel: 'Queues', resourceCount: null },
  ],
};

function findWidgetHeading(title: string): Promise<HTMLElement> {
  return screen.findByRole('heading', { level: 2, name: title });
}

async function removeWidget(title: string): Promise<void> {
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: `More actions for ${title}` }));
  await user.click(await screen.findByRole('menuitem', { name: 'Remove' }));
  await waitFor(() => {
    expect(screen.queryByRole('heading', { level: 2, name: title })).not.toBeInTheDocument();
  });
}

describe('DashboardPage', () => {
  it('should show the page title with the layout actions', async () => {
    // Arrange
    mockApi({});

    // Act
    renderApp('/');

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: /Console Home/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reset to default layout' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add widgets' })).toBeInTheDocument();
  });

  it('should show the default widgets when no layout was saved', async () => {
    // Arrange
    mockApi({});

    // Act
    renderApp('/');

    // Assert
    expect(await findWidgetHeading('Recently visited')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Resources' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Emulator health' })).toBeInTheDocument();
  });

  describe('emulator health', () => {
    it('should show the status, endpoint, Region and account when connected', async () => {
      // Arrange
      mockApi({});

      // Act
      renderApp('/');

      // Assert
      const health = within(await screen.findByTestId('emulator-health'));
      expect(await health.findByText('Connected')).toBeInTheDocument();
      expect(health.getByText('https://127.0.0.1:9297')).toBeInTheDocument();
      expect(health.getByText('us-east-1')).toBeInTheDocument();
      expect(health.getByText('United States (N. Virginia)')).toBeInTheDocument();
      expect(health.getByText('000000000000')).toBeInTheDocument();
    });

    it('should show the error and a page-level warning when disconnected', async () => {
      // Arrange
      mockApi({ '/api/health': { body: disconnectedHealth } });

      // Act
      renderApp('/');

      // Assert
      expect(await screen.findByText('Emulator disconnected')).toBeInTheDocument();
      const health = within(screen.getByTestId('emulator-health'));
      expect(health.getByText('Disconnected')).toBeInTheDocument();
      expect(health.getByText('connect ECONNREFUSED 127.0.0.1:9297')).toBeInTheDocument();
    });

    it('should treat an unreachable API as disconnected', async () => {
      // Arrange
      mockApi({ '/api/health': { status: 502, body: 'Bad gateway' } });

      // Act
      renderApp('/');

      // Assert
      expect(await screen.findByText('Emulator disconnected')).toBeInTheDocument();
      const health = within(screen.getByTestId('emulator-health'));
      expect(health.getByText('Disconnected')).toBeInTheDocument();
    });
  });

  describe('resources', () => {
    it('should list each service with its resource type and count, or a dash when unknown', async () => {
      // Arrange
      mockApi({ '/api/services': { body: servicesBody } });

      // Act
      renderApp('/');

      // Assert
      const table = within(await screen.findByRole('table', { name: 'Resources' }));
      const s3Row = within((await table.findByRole('link', { name: 'S3' })).closest('tr')!);
      expect(await s3Row.findByText('3')).toBeInTheDocument();
      expect(s3Row.getByText('Buckets')).toBeInTheDocument();
      const sqsLink = table.getByRole('link', { name: 'Simple Queue Service' });
      expect(sqsLink).toHaveAttribute('href', '/sqs/queues');
      const sqsRow = within(sqsLink.closest('tr')!);
      expect(sqsRow.getByText('Queues')).toBeInTheDocument();
      expect(sqsRow.getByText('-')).toBeInTheDocument();
    });

    it('should show the AWS service icon next to each service', async () => {
      // Arrange
      mockApi({ '/api/services': { body: servicesBody } });

      // Act
      renderApp('/');

      // Assert
      const table = within(await screen.findByRole('table', { name: 'Resources' }));
      const s3Row = (await table.findByRole('link', { name: 'S3' })).closest('tr')!;
      const sqsRow = table.getByRole('link', { name: 'Simple Queue Service' }).closest('tr')!;
      expect(s3Row.querySelector('img')?.getAttribute('src')).toMatch(/\/service-icons\/s3\.svg$/);
      expect(sqsRow.querySelector('img')?.getAttribute('src')).toMatch(
        /\/service-icons\/sqs\.svg$/,
      );
    });

    it('should show a retry alert when the counts cannot be loaded', async () => {
      // Arrange
      mockApi({
        '/api/services': {
          status: 503,
          body: { error: { code: 'EMULATOR_UNREACHABLE', message: 'Emulator unreachable' } },
        },
      });

      // Act
      renderApp('/');

      // Assert
      expect(await screen.findByText('Failed to load resource counts')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    });
  });

  describe('recently visited', () => {
    it('should show an empty state when no service was visited', async () => {
      // Arrange
      mockApi({});

      // Act
      renderApp('/');

      // Assert
      expect(await screen.findByText('No recently visited services')).toBeInTheDocument();
    });

    it('should link each visited service to its home page, most recent first', async () => {
      // Arrange
      mockApi({});
      recordServiceVisit('s3');
      recordServiceVisit('sqs');

      // Act
      renderApp('/');

      // Assert
      const recentlyVisited = within(
        await screen.findByRole('navigation', { name: 'Recently visited' }),
      );
      const links = recentlyVisited.getAllByRole('link');
      expect(links.map((link) => link.textContent)).toEqual(['Simple Queue Service', 'S3']);
      expect(links[0]).toHaveAttribute('href', '/sqs/queues');
    });

    it('should show the AWS service icon before each visited service', async () => {
      // Arrange
      mockApi({});
      recordServiceVisit('s3');
      recordServiceVisit('sqs');

      // Act
      renderApp('/');

      // Assert
      const recentlyVisited = await screen.findByRole('navigation', { name: 'Recently visited' });
      const iconSources = Array.from(recentlyVisited.querySelectorAll('img'), (image) =>
        image.getAttribute('src'),
      );
      expect(iconSources).toEqual([
        expect.stringMatching(/\/service-icons\/sqs\.svg$/),
        expect.stringMatching(/\/service-icons\/s3\.svg$/),
      ]);
    });

    it('should open the services menu from the All services button', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({});
      renderApp('/');

      // Act
      await user.click(await screen.findByRole('button', { name: 'All services' }));

      // Assert
      const servicesMenu = within(screen.getByRole('navigation', { name: 'Services' }));
      expect(servicesMenu.getByRole('list', { name: 'All services' })).toBeInTheDocument();
    });
  });

  describe('layout', () => {
    it('should remove a widget from its actions menu and keep it removed after a reload', async () => {
      // Arrange
      mockApi({});
      const { unmount } = renderApp('/');

      // Act
      await removeWidget('Resources');
      unmount();
      renderApp('/');

      // Assert
      expect(await findWidgetHeading('Recently visited')).toBeInTheDocument();
      expect(
        screen.queryByRole('heading', { level: 2, name: 'Resources' }),
      ).not.toBeInTheDocument();
    });

    it('should bring back the removed widgets when the layout is reset', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({});
      renderApp('/');
      await removeWidget('Emulator health');

      // Act
      await user.click(screen.getByRole('button', { name: 'Reset to default layout' }));

      // Assert
      expect(await findWidgetHeading('Emulator health')).toBeInTheDocument();
      expect(window.localStorage.getItem(LAYOUT_STORAGE_KEY)).toBeNull();
    });

    it('should add a removed widget back from the Add widgets dialog', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({});
      renderApp('/');
      await removeWidget('Recently visited');

      // Act
      await user.click(screen.getByRole('button', { name: 'Add widgets' }));
      const dialog = within(screen.getByRole('dialog'));
      await user.click(dialog.getByRole('checkbox', { name: /Recently visited/ }));
      await user.click(dialog.getByRole('button', { name: 'Add widgets' }));

      // Assert
      expect(await findWidgetHeading('Recently visited')).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('should offer no widget to add when every widget is on the page', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({});
      renderApp('/');

      // Act
      await user.click(await screen.findByRole('button', { name: 'Add widgets' }));

      // Assert
      const dialog = within(screen.getByRole('dialog'));
      expect(dialog.getByText('Every widget is already on Console Home.')).toBeInTheDocument();
      expect(dialog.getByRole('button', { name: 'Add widgets' })).toBeDisabled();
    });

    it('should use the default layout when the saved layout cannot be read', async () => {
      // Arrange
      mockApi({});
      window.localStorage.setItem(LAYOUT_STORAGE_KEY, '{not json');

      // Act
      renderApp('/');

      // Assert
      expect(await findWidgetHeading('Recently visited')).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 2, name: 'Resources' })).toBeInTheDocument();
    });

    it('should skip unknown widgets in a saved layout', async () => {
      // Arrange
      mockApi({});
      window.localStorage.setItem(
        LAYOUT_STORAGE_KEY,
        JSON.stringify([{ id: 'costAndUsage' }, { id: 'resources', columnSpan: 2, rowSpan: 5 }]),
      );

      // Act
      renderApp('/');

      // Assert
      expect(await findWidgetHeading('Resources')).toBeInTheDocument();
      expect(
        screen.queryByRole('heading', { level: 2, name: 'Recently visited' }),
      ).not.toBeInTheDocument();
    });
  });

  describe('help', () => {
    it('should open the help panel of a widget from its Info link', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({});
      renderApp('/');

      // Act
      await user.click(
        await screen.findByRole('button', { name: 'Information about Emulator health' }),
      );

      // Assert
      const helpPanel = within(screen.getByRole('complementary', { name: 'Help panel' }));
      expect(helpPanel.getByRole('heading', { name: 'Emulator health' })).toBeInTheDocument();
    });

    it('should open the Console Home help from the page Info link', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({});
      renderApp('/');

      // Act
      await user.click(
        await screen.findByRole('button', { name: 'Information about Console Home' }),
      );

      // Assert
      const helpPanel = within(screen.getByRole('complementary', { name: 'Help panel' }));
      expect(helpPanel.getByRole('heading', { name: 'Arrange the widgets' })).toBeInTheDocument();
    });
  });
});
