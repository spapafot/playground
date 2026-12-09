import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';

import { DOCS_URL, FEEDBACK_URL, SUPPORT_URL } from './AmplifyHeader';
import { AmplifyLayout, type AmplifyLayoutNav } from './AmplifyLayout';
import { resetNavbarState } from './navbar-state';

const APP_ID = 'd1abc';

const APP_BREADCRUMBS = [
  { text: 'my-site', href: '/amplify/apps/d1abc' },
  { text: 'Access logs' },
] as const;

function renderLayout(
  path: string,
  nav: AmplifyLayoutNav = { nav: 'app', appId: APP_ID, appName: 'my-site' },
  breadcrumbs: readonly { text: string; href?: string }[] = APP_BREADCRUMBS,
) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AmplifyLayout {...nav} breadcrumbs={breadcrumbs}>
        <p>Page body</p>
      </AmplifyLayout>
    </MemoryRouter>,
  );
}

function appNavigation() {
  return screen.getByRole('navigation', { name: 'App' });
}

describe('AmplifyLayout', () => {
  afterEach(() => {
    resetNavbarState();
  });

  describe('app navbar', () => {
    it('should mark the link of the current page and open its section', () => {
      // Arrange / Act
      renderLayout(`/amplify/apps/${APP_ID}/access-logs`);

      // Assert
      const navigation = appNavigation();
      expect(within(navigation).getByRole('link', { name: 'Access logs' })).toHaveAttribute(
        'aria-current',
        'page',
      );
      expect(within(navigation).getByRole('button', { name: 'Monitoring' })).toHaveAttribute(
        'aria-expanded',
        'true',
      );
      expect(within(navigation).getByRole('button', { name: 'Hosting' })).toHaveAttribute(
        'aria-expanded',
        'false',
      );
      expect(within(navigation).getByRole('link', { name: 'Overview' })).not.toHaveAttribute(
        'aria-current',
      );
    });

    it('should keep the parent link active on a nested page', () => {
      // Arrange / Act
      renderLayout(`/amplify/apps/${APP_ID}/general/edit`);

      // Assert
      const navigation = appNavigation();
      expect(within(navigation).getByRole('link', { name: 'General settings' })).toHaveAttribute(
        'aria-current',
        'page',
      );
      expect(within(navigation).getByRole('button', { name: 'App settings' })).toHaveAttribute(
        'aria-expanded',
        'true',
      );
      expect(within(navigation).getByRole('link', { name: 'Branch settings' })).not.toHaveAttribute(
        'aria-current',
      );
    });

    it('should open and close a section when its expander is clicked', async () => {
      // Arrange
      const user = userEvent.setup();
      renderLayout(`/amplify/apps/${APP_ID}/overview`);
      const hosting = within(appNavigation()).getByRole('button', { name: 'Hosting' });

      // Act
      await user.click(hosting);

      // Assert
      expect(hosting).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByRole('link', { name: 'Custom domains' })).toHaveAttribute(
        'href',
        `/amplify/apps/${APP_ID}/domains`,
      );

      // Act
      await user.click(hosting);

      // Assert
      expect(hosting).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByRole('link', { name: 'Custom domains' })).not.toBeInTheDocument();
    });

    it('should collapse to a rail and open again', async () => {
      // Arrange
      const user = userEvent.setup();
      renderLayout(`/amplify/apps/${APP_ID}/overview`);

      // Act
      await user.click(within(appNavigation()).getByRole('button', { name: 'Close' }));

      // Assert
      expect(screen.queryByRole('navigation', { name: 'App' })).not.toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('button', { name: 'Open navigation' }));

      // Assert
      expect(appNavigation()).toHaveTextContent('my-site');
    });
  });

  it('should link Deployments to the encoded branch in the branch navbar', () => {
    // Arrange / Act
    renderLayout(`/amplify/apps/${APP_ID}/branches/feature%2Flogin/deployments`, {
      nav: 'branch',
      appId: APP_ID,
      branchName: 'feature/login',
    });

    // Assert
    const navigation = screen.getByRole('navigation', { name: 'Branch' });
    expect(navigation).toHaveTextContent('feature/login');
    const deployments = within(navigation).getByRole('link', { name: 'Deployments' });
    expect(deployments).toHaveAttribute(
      'href',
      `/amplify/apps/${APP_ID}/branches/feature%2Flogin/deployments`,
    );
    expect(deployments).toHaveAttribute('aria-current', 'page');
  });

  it('should show no navbar when nav is none', () => {
    // Arrange / Act
    renderLayout('/amplify/apps', { nav: 'none' });

    // Assert
    expect(screen.queryByRole('navigation', { name: 'App' })).not.toBeInTheDocument();
    expect(screen.getByText('Page body')).toBeInTheDocument();
  });

  describe('header', () => {
    it('should show only the logo, with no breadcrumb trail, on All apps', () => {
      // Arrange / Act
      renderLayout('/amplify/apps', { nav: 'none' }, []);

      // Assert
      expect(screen.queryByRole('navigation', { name: 'Breadcrumb' })).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Amplify, all apps' })).toHaveAttribute(
        'href',
        '/amplify/apps',
      );
    });

    it('should start the breadcrumbs with All apps and mark the last crumb as the current page', () => {
      // Arrange / Act
      renderLayout(`/amplify/apps/${APP_ID}/access-logs`);

      // Assert
      expect(screen.getByRole('link', { name: 'All apps' })).toHaveAttribute(
        'href',
        '/amplify/apps',
      );
      expect(screen.getByRole('link', { name: 'my-site' })).toHaveAttribute(
        'href',
        '/amplify/apps/d1abc',
      );
      const current = screen
        .getAllByText('Access logs')
        .find((element) =>
          element.closest('[aria-current="page"]')?.classList.contains('amplify-breadcrumbs__link'),
        );
      expect(current).toBeDefined();
    });

    it('should open the feedback, support and docs links in a new tab', () => {
      // Arrange / Act
      renderLayout(`/amplify/apps/${APP_ID}/overview`);

      // Assert
      const links = [
        [/Give feedback/, FEEDBACK_URL],
        [/Support/, SUPPORT_URL],
        [/Docs/, DOCS_URL],
      ] as const;
      for (const [name, href] of links) {
        const link = screen.getByRole('link', { name });
        expect(link).toHaveAttribute('href', href);
        expect(link).toHaveAttribute('target', '_blank');
        expect(link).toHaveAttribute('rel', 'noreferrer');
        expect(link).toHaveAccessibleName(expect.stringMatching(/opens in a new tab/i));
      }
    });
  });
});
