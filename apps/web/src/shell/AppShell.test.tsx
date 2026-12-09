import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { serviceRegistry } from '../services/registry';
import { errorBody, mockApi, renderApp } from '../test/test-utils';

const emptyQueueApi = {
  '/api/sqs/queues': { body: { queues: [] } },
  '/api/sqs/queues/orders': {
    status: 404,
    body: errorBody('QueueDoesNotExist', 'The specified queue does not exist.'),
  },
};

describe('AppShell', () => {
  it('should show the disclaimer footer on every page', () => {
    // Arrange
    mockApi({});

    // Act
    renderApp('/');

    // Assert
    expect(
      screen.getByText(
        'Playground is an independent community project and is not affiliated with or ' +
          'endorsed by AWS.',
      ),
    ).toBeInTheDocument();
  });

  it('should set the document title from the page, service and region', async () => {
    // Arrange
    mockApi(emptyQueueApi);

    // Act
    renderApp('/sqs/queues');

    // Assert
    await waitFor(() => {
      expect(document.title).toBe('Queues | Simple Queue Service | us-east-1');
    });
  });

  it('should show breadcrumbs from the service root to the current page', () => {
    // Arrange
    mockApi(emptyQueueApi);

    // Act
    renderApp('/sqs/queues/orders');

    // Assert
    const breadcrumbs = within(screen.getByRole('navigation', { name: 'Breadcrumbs' }));
    expect(breadcrumbs.getByRole('link', { name: 'Amazon SQS' })).toBeInTheDocument();
    expect(breadcrumbs.getByRole('link', { name: 'Queues' })).toBeInTheDocument();
    expect(breadcrumbs.getAllByText('orders').length).toBeGreaterThan(0);
  });

  it('should keep the list link active in the side navigation on a detail page', () => {
    // Arrange
    mockApi(emptyQueueApi);

    // Act
    renderApp('/sqs/queues/orders');

    // Assert
    const sideNavigation = within(screen.getByRole('navigation', { name: 'Service navigation' }));
    expect(sideNavigation.getByRole('link', { name: 'Queues' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('should open a form page with the side navigation closed', async () => {
    // Arrange
    mockApi({ '/api/sns/topics': { body: { topics: [] } } });

    // Act
    renderApp('/sns/topics/create');

    // Assert
    const toggle = await screen.findByRole('button', { name: 'Open service navigation' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  it('should decode encoded route parameters for breadcrumbs', async () => {
    // Arrange
    const topicArn = 'arn:aws:sns:us-east-1:000000000000:orders';
    mockApi({ '/api/sns/topics': { body: { topics: [] } } });

    // Act
    renderApp(`/sns/topics/${encodeURIComponent(topicArn)}/publish`);

    // Assert
    const breadcrumbs = within(screen.getByRole('navigation', { name: 'Breadcrumbs' }));
    expect(breadcrumbs.getByRole('link', { name: 'orders' })).toBeInTheDocument();
  });

  it('should redirect a service base path to its home page', async () => {
    // Arrange
    mockApi({ '/api/s3/buckets': { body: { buckets: [] } } });

    // Act
    renderApp('/s3');

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'Buckets' })).toBeInTheDocument();
  });

  it('should open a registered service from the services menu', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(emptyQueueApi);
    renderApp('/');

    // Act
    await user.click(screen.getByRole('button', { name: 'Services' }));
    const servicesMenu = within(screen.getByRole('navigation', { name: 'Services' }));
    await user.click(servicesMenu.getByRole('link', { name: /Simple Queue Service/ }));

    // Assert
    expect(await screen.findByText('No queues')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Services' })).not.toBeInTheDocument();
  });

  it('should list every registered service with its description in the services menu', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({});
    renderApp('/');

    // Act
    await user.click(screen.getByRole('button', { name: 'Services' }));

    // Assert
    const servicesMenu = within(screen.getByRole('navigation', { name: 'Services' }));
    expect(servicesMenu.getAllByText('All services').length).toBeGreaterThan(0);
    for (const service of serviceRegistry) {
      expect(servicesMenu.getByText(service.description)).toBeInTheDocument();
    }
  });

  it('should list only the services of a category when the category is selected', async () => {
    // Arrange
    const user = userEvent.setup();
    const category = 'Application Integration';
    mockApi({});
    renderApp('/');
    await user.click(screen.getByRole('button', { name: 'Services' }));
    const servicesMenu = within(screen.getByRole('navigation', { name: 'Services' }));

    // Act
    await user.click(servicesMenu.getByRole('button', { name: category }));

    // Assert
    const categoryList = within(servicesMenu.getByRole('list', { name: category }));
    for (const service of serviceRegistry) {
      const description = categoryList.queryByText(service.description);
      if (service.category === category) {
        expect(description).toBeInTheDocument();
      } else {
        expect(description).not.toBeInTheDocument();
      }
    }
  });

  it('should close the services menu with its close button', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({});
    renderApp('/');
    await user.click(screen.getByRole('button', { name: 'Services' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Close services menu' }));

    // Assert
    expect(screen.queryByRole('navigation', { name: 'Services' })).not.toBeInTheDocument();
  });

  it('should show the account, region and endpoint in the account menu', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({});
    renderApp('/');

    // Act
    await user.click(await screen.findByRole('button', { name: 'Account 000000000000' }));

    // Assert
    const accountDetails = within(screen.getByRole('group', { name: 'Account details' }));
    expect(accountDetails.getByText('0000-0000-0000')).toBeInTheDocument();
    expect(accountDetails.getByText('United States (N. Virginia) (us-east-1)')).toBeInTheDocument();
    expect(await accountDetails.findByText('https://127.0.0.1:9297')).toBeInTheDocument();
    expect(accountDetails.getByRole('button', { name: 'Copy Endpoint' })).toBeInTheDocument();
  });

  it('should label the account button with the account and the emulator endpoint', async () => {
    // Arrange
    mockApi({});

    // Act
    renderApp('/');

    // Assert
    const accountButton = await screen.findByRole('button', { name: 'Account 000000000000' });
    expect(await within(accountButton).findByText('127.0.0.1:9297')).toBeInTheDocument();
    expect(within(accountButton).getByText('000000000000')).toBeInTheDocument();
  });

  it('should show the region name and list it as the only region', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({});
    renderApp('/');

    // Act
    await user.click(
      await screen.findByRole('button', { name: 'Regions (United States (N. Virginia))' }),
    );

    // Assert
    const regions = within(screen.getByRole('group', { name: 'Regions' }));
    expect(regions.getByText('N. Virginia')).toBeInTheDocument();
    expect(regions.getByText('us-east-1')).toBeInTheDocument();
    expect(regions.getAllByRole('listitem')).toHaveLength(1);
  });

  it('should show the emulator connection status in the top bar', async () => {
    // Arrange
    mockApi({});

    // Act
    renderApp('/sqs/queues');

    // Assert
    const topBar = within(screen.getByRole('navigation', { name: 'Global' }));
    expect(await topBar.findByText('Connected')).toBeInTheDocument();
  });

  it('should open the help panel of the current service from the toolbar', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(emptyQueueApi);
    renderApp('/sqs/queues');

    // Act
    await user.click(await screen.findByRole('button', { name: 'Open help panel' }));

    // Assert
    const helpPanel = within(screen.getByRole('complementary', { name: 'Help panel' }));
    expect(helpPanel.getByRole('heading', { name: 'Amazon SQS' })).toBeInTheDocument();
  });

  it('should open the help panel from the help and support menu', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({});
    renderApp('/');
    await user.click(await screen.findByRole('button', { name: 'Help & support' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Help' }));

    // Assert
    const helpPanel = within(screen.getByRole('complementary', { name: 'Help panel' }));
    expect(helpPanel.getByRole('heading', { name: 'Console Home' })).toBeInTheDocument();
  });

  it('should link the help and support menu to the emulator documentation', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({});
    renderApp('/');

    // Act
    await user.click(await screen.findByRole('button', { name: 'Help & support' }));

    // Assert
    const link = screen.getByRole('link', { name: /AWS Emulator documentation/ });
    expect(link).toHaveAttribute('href', 'https://github.com/aws/aws-emulator');
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('should open Console Home with the side navigation closed', async () => {
    // Arrange
    mockApi({});

    // Act
    renderApp('/');

    // Assert
    const toggle = await screen.findByRole('button', { name: 'Open service navigation' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  it('should list the services by category in the Console Home side navigation', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(emptyQueueApi);
    renderApp('/');

    // Act
    await user.click(await screen.findByRole('button', { name: 'Open service navigation' }));

    // Assert
    const sideNavigation = within(screen.getByRole('navigation', { name: 'Service navigation' }));
    expect(sideNavigation.getByText('Application Integration')).toBeInTheDocument();
    expect(sideNavigation.getByRole('link', { name: 'Amazon SQS' })).toHaveAttribute(
      'href',
      '/sqs/queues',
    );
  });

  describe('when a service draws its own page chrome', () => {
    const amplifyApi = { '/api/amplify/apps': { body: { apps: [] } } };

    it('should show the top bar, the page and the footer without the Cloudscape layout', async () => {
      // Arrange
      mockApi(amplifyApi);

      // Act
      renderApp('/amplify/apps');

      // Assert
      await waitFor(() => {
        expect(document.title).toBe('All Apps | Amplify | us-east-1');
      });
      expect(screen.getByRole('navigation', { name: 'Global' })).toBeInTheDocument();
      expect(
        screen.getByText(/Playground is an independent community project/),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('navigation', { name: 'Service navigation' }),
      ).not.toBeInTheDocument();
      expect(screen.queryByRole('navigation', { name: 'Breadcrumbs' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Open help panel' })).not.toBeInTheDocument();
    });

    it('should set the document title from the page, service and region', async () => {
      mockApi(amplifyApi);

      renderApp('/amplify/apps');

      await waitFor(() => {
        expect(document.title).toBe('All Apps | Amplify | us-east-1');
      });
    });

    it('should still show the disconnected warning above the page', async () => {
      // Arrange
      mockApi({
        ...amplifyApi,
        '/api/health': {
          body: {
            status: 'disconnected',
            endpoint: 'https://127.0.0.1:9297',
            region: 'us-east-1',
            accountId: null,
            error: 'connect ECONNREFUSED 127.0.0.1:9297',
          },
        },
      });

      // Act
      renderApp('/amplify/apps');

      // Assert
      expect(await screen.findByText('Emulator disconnected')).toBeInTheDocument();
    });

    it('should open an app on its overview', async () => {
      mockApi(amplifyApi);

      renderApp('/amplify/apps/d1a2b3c4');

      await waitFor(() => {
        expect(document.title).toBe('App Overview | Amplify | us-east-1');
      });
    });
  });

  it('should keep the Cloudscape layout for the other services', async () => {
    mockApi(emptyQueueApi);

    renderApp('/sqs/queues');

    expect(
      await screen.findByRole('navigation', { name: 'Service navigation' }),
    ).toBeInTheDocument();
  });

  it('should show a not found page for an unknown path', () => {
    // Arrange
    mockApi({});

    // Act
    renderApp('/does-not-exist');

    // Assert
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument();
  });
});
