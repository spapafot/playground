import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../test/test-utils';
import { makeApp, makeBranch, makeJob } from '../deployments/test-fixtures';
import { dismissAmplifyToast, resetNavbarState } from '../ui';

const APPS_PATH = '/api/amplify/apps';

describe('AllAppsPage', () => {
  afterEach(() => {
    resetNavbarState();
    dismissAmplifyToast();
  });

  describe('when there is no app', () => {
    it('should show the landing with its calls to action', async () => {
      // Arrange
      mockApi({ [APPS_PATH]: { body: { apps: [] } } });

      // Act
      renderApp('/amplify/apps');

      // Assert
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Ship fullstack apps fast' }),
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Deploy an app' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Develop faster' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'How to get started' })).toBeInTheDocument();
    });

    it('should show the three feature sections and "How to get started" as h2s in order', async () => {
      // Arrange
      mockApi({ [APPS_PATH]: { body: { apps: [] } } });

      // Act
      renderApp('/amplify/apps');
      await screen.findByRole('heading', { level: 1, name: 'Ship fullstack apps fast' });

      // Assert
      const sectionHeadings = screen
        .getAllByRole('heading', { level: 2 })
        .map((heading) => heading.textContent);
      expect(sectionHeadings).toEqual([
        'Develop faster',
        'Ship with confidence',
        'Extend without limits',
        'How to get started',
      ]);
      expect(screen.getByText(/Easily spin up new environments/)).toBeInTheDocument();
      expect(
        await screen.findByRole('textbox', { name: 'amplify/backend.ts' }),
      ).toBeInTheDocument();
    });

    it('should make "Deploy an app" the only primary button of the landing', async () => {
      // Arrange
      mockApi({ [APPS_PATH]: { body: { apps: [] } } });

      // Act
      renderApp('/amplify/apps');
      const deploy = await screen.findByRole('button', { name: 'Deploy an app' });

      // Assert
      expect(deploy).toHaveClass('amplify-button--primary');
      expect(screen.getByRole('button', { name: 'Start with a template' })).not.toHaveClass(
        'amplify-button--primary',
      );
      expect(screen.getByRole('button', { name: 'Create new app' })).not.toHaveClass(
        'amplify-button--primary',
      );
    });

    it('should switch the code sample with the Backend code and Frontend code toggle', async () => {
      // Arrange
      mockApi({ [APPS_PATH]: { body: { apps: [] } } });
      const user = userEvent.setup();
      renderApp('/amplify/apps');
      expect(
        await screen.findByRole('textbox', { name: 'amplify/data/resource.ts' }),
      ).toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('button', { name: 'Frontend code' }));

      // Assert
      expect(await screen.findByRole('textbox', { name: 'src/App.tsx' })).toBeInTheDocument();
      expect(
        screen.queryByRole('textbox', { name: 'amplify/data/resource.ts' }),
      ).not.toBeInTheDocument();
    });

    it('should open step 1 from "Create new app" under "How to get started"', async () => {
      // Arrange
      mockApi({ [APPS_PATH]: { body: { apps: [] } } });
      const user = userEvent.setup();
      renderApp('/amplify/apps');

      // Act
      await user.click(await screen.findByRole('button', { name: 'Create new app' }));

      // Assert
      expect(
        await screen.findByRole('heading', { name: 'Start building with Amplify' }),
      ).toBeInTheDocument();
    });

    it('should link "Read Docs" to the Amplify docs in a new tab without an external icon', async () => {
      // Arrange
      mockApi({ [APPS_PATH]: { body: { apps: [] } } });

      // Act
      renderApp('/amplify/apps');

      // Assert
      const link = await screen.findByRole('link', { name: 'Read Docs (opens in a new tab)' });
      expect(link).toHaveAttribute('target', '_blank');
      expect(link.querySelector('svg')).toBeNull();
    });

    it('should open step 1 with the templates expanded from "Start with a template"', async () => {
      // Arrange
      mockApi({ [APPS_PATH]: { body: { apps: [] } } });
      const user = userEvent.setup();
      renderApp('/amplify/apps');

      // Act
      await user.click(await screen.findByRole('button', { name: 'Start with a template' }));

      // Assert
      expect(
        await screen.findByRole('heading', { name: 'Start building with Amplify' }),
      ).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /Next\.js \(App router\)/ })).toBeVisible();
    });
  });

  describe('when apps exist', () => {
    function mockTwoApps(): void {
      mockApi({
        [APPS_PATH]: {
          body: {
            apps: [
              makeApp({ appId: 'd1abc', name: 'my-site' }),
              makeApp({
                appId: 'd2xyz',
                name: 'other-site',
                wafConfiguration: { webAclArn: 'arn:acl', wafStatus: null, statusReason: null },
              }),
            ],
          },
        },
        '/api/amplify/apps/d1abc/branches': { body: { branches: [makeBranch()] } },
        '/api/amplify/apps/d2xyz/branches': { body: { branches: [] } },
        '/api/amplify/apps/d1abc/branches/staging/jobs': { body: { jobs: [makeJob()] } },
      });
    }

    it('should show one card per app with the production branch and its status', async () => {
      // Arrange
      mockTwoApps();

      // Act
      renderApp('/amplify/apps');

      // Assert
      const cards = await screen.findAllByRole('group', { name: 'View app' });
      expect(cards).toHaveLength(2);
      expect(screen.getByLabelText('Apps count 2')).toHaveTextContent('2');
      const mySite = cards.find((card) => within(card).queryByText('my-site'));
      expect(mySite).toBeDefined();
      expect(await within(mySite as HTMLElement).findByText('Deployed')).toBeInTheDocument();
      expect(within(mySite as HTMLElement).getByText('staging')).toBeInTheDocument();
      expect(within(mySite as HTMLElement).getByText('Not enabled')).toBeInTheDocument();
      const otherSite = cards.find((card) => within(card).queryByText('other-site'));
      expect(within(otherSite as HTMLElement).getByText('Enabled')).toBeInTheDocument();
    });

    it('should filter the cards by name and say when nothing matches', async () => {
      // Arrange
      mockTwoApps();
      const user = userEvent.setup();
      renderApp('/amplify/apps');
      await screen.findAllByRole('group', { name: 'View app' });

      // Act
      await user.type(screen.getByPlaceholderText('Search...'), 'other');

      // Assert
      expect(screen.getAllByRole('group', { name: 'View app' })).toHaveLength(1);
      await user.clear(screen.getByPlaceholderText('Search...'));
      await user.type(screen.getByPlaceholderText('Search...'), 'nothing');
      expect(screen.getByText('No apps match your search.')).toBeInTheDocument();
    });

    it('should open the overview when a card is clicked', async () => {
      // Arrange
      mockTwoApps();
      const user = userEvent.setup();
      renderApp('/amplify/apps');
      const [firstCard] = await screen.findAllByRole('group', { name: 'View app' });

      // Act
      await user.click(firstCard as HTMLElement);

      // Assert
      expect(await screen.findByText(/: Overview$/)).toBeInTheDocument();
    });
  });

  describe('when the apps cannot be loaded', () => {
    it('should show the error with a retry', async () => {
      // Arrange
      mockApi({ [APPS_PATH]: { status: 503, body: errorBody('EMULATOR_UNREACHABLE', 'Down') } });

      // Act
      renderApp('/amplify/apps');

      // Assert
      expect(await screen.findByText('Failed to load apps')).toBeInTheDocument();
      expect(screen.getByText('Down')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    });

    it('should show the loading state while the list is on its way', async () => {
      // Arrange: a fetch that never answers keeps the page loading.
      vi.stubGlobal(
        'fetch',
        vi.fn(() => new Promise<Response>(() => undefined)),
      );

      // Act
      renderApp('/amplify/apps');

      // Assert
      expect(await screen.findByText('Loading apps')).toBeInTheDocument();
    });
  });
});
