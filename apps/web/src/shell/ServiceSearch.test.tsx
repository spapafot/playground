import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { serviceRegistry } from '../services/registry';
import { snsService } from '../services/sns/sns-service';
import { mockApi, renderApp } from '../test/test-utils';
import { readFavoriteServiceIds } from './favorite-services';
import { searchConsole, topFeatures } from './search-results';

function findSearch() {
  return screen.findByRole('combobox', { name: 'Search services and features' });
}

describe('ServiceSearch', () => {
  it('should group the results into services and features', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({});
    renderApp('/');

    // Act
    await user.type(await findSearch(), 'queue');

    // Assert
    const services = screen.getByRole('region', { name: 'Services' });
    expect(within(services).getAllByRole('option')).toHaveLength(1);
    expect(within(services).getByText('SQS Managed Message Queues')).toBeVisible();
    const features = screen.getByRole('region', { name: 'Features' });
    expect(within(features).getAllByText('Simple Queue Service feature')[0]).toBeVisible();
    const categories = screen.getByRole('navigation', { name: 'Search result categories' });
    expect(within(categories).getByRole('button', { name: 'Services' })).toHaveAttribute(
      'aria-current',
      'true',
    );
  });

  it('should open the page of a feature', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ '/api/sns/subscriptions': { body: { subscriptions: [] } } });
    renderApp('/');
    const search = await findSearch();
    await user.type(search, 'sns subscriptions');

    // Act
    await user.click(await screen.findByRole('option', { name: /^Subscriptions/ }));

    // Assert
    await waitFor(() => {
      expect(document.title).toBe('Subscriptions | Simple Notification Service | us-east-1');
    });
    expect(search).toHaveValue('');
    expect(search).toHaveFocus();
    expect(screen.queryByRole('listbox', { name: 'Search results' })).not.toBeInTheDocument();
  });

  it('should open the home page of a service', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ '/api/sqs/queues': { body: { queues: [] } } });
    renderApp('/');
    await user.type(await findSearch(), 'SQS Managed');

    // Act
    await user.click(await screen.findByRole('option', { name: /^Simple Queue Service/ }));

    // Assert
    expect(await screen.findByText('No queues')).toBeInTheDocument();
  });

  it('should open the first result on Enter without a chosen one', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ '/api/lambda/functions': { body: { functions: [] } } });
    renderApp('/');
    const search = await findSearch();

    // Act
    await user.type(search, 'lambda{Enter}');

    // Assert
    await waitFor(() => {
      expect(document.title).toMatch(/\| Lambda \| us-east-1$/);
    });
    expect(search).toHaveValue('');
  });

  it('should move through the results of both groups with the arrow keys', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ '/api/sns/topics': { body: { topics: [] } } });
    renderApp('/');
    const search = await findSearch();
    await user.type(search, 'sns');
    const [service, firstFeature] = screen.getAllByRole('option');
    expect(service).toHaveAttribute('aria-selected', 'true');
    expect(search).toHaveAttribute('aria-activedescendant', service?.id);

    // Act
    await user.keyboard('{ArrowDown}');

    // Assert
    expect(firstFeature).toHaveAttribute('aria-selected', 'true');
    expect(service).toHaveAttribute('aria-selected', 'false');
    expect(search).toHaveAttribute('aria-activedescendant', firstFeature?.id);
    await user.keyboard('{ArrowUp}{ArrowUp}');
    expect(screen.getAllByRole('option').at(-1)).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowDown}{Enter}');
    await waitFor(() => expect(document.title).toMatch(/\| Simple Notification Service \|/));
  });

  it.each(['zzzz', 'sqs/queues', '/sqs/queues', 'service:sqs:/sqs/queues', ''])(
    'should stay on the page and keep the text on Enter after "%s"',
    async (typed) => {
      // Arrange
      const user = userEvent.setup();
      mockApi({});
      renderApp('/');
      const search = await findSearch();
      const title = document.title;

      // Act
      await user.click(search);
      if (typed) await user.keyboard(typed);
      await user.keyboard('{Enter}');

      // Assert
      expect(document.title).toBe(title);
      expect(screen.getByRole('heading', { level: 1, name: 'Console Home' })).toBeInTheDocument();
      expect(search).toHaveValue(typed);
    },
  );

  it('should list every service and no feature while nothing is typed', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({});
    renderApp('/');

    // Act
    await user.click(await findSearch());

    // Assert
    expect(screen.getAllByRole('option')).toHaveLength(serviceRegistry.length);
    expect(screen.queryByRole('region', { name: 'Features' })).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { selected: true })).not.toBeInTheDocument();
  });

  it('should show three results of a group, and more on demand', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({});
    renderApp('/');
    const search = await findSearch();
    await user.type(search, 'bedrock');
    const features = screen.getByRole('region', { name: 'Features' });
    expect(within(features).getAllByRole('option')).toHaveLength(3);

    // Act
    await user.click(screen.getByRole('button', { name: 'Show more Features results' }));

    // Assert
    const listed = within(features).getAllByRole('option');
    expect(listed).toHaveLength(23);
    expect(listed[3]).toHaveAttribute('aria-selected', 'true');
    expect(search).toHaveFocus();
    await user.type(search, ' agent');
    expect(within(features).getAllByRole('option')).toHaveLength(3);
  });

  it('should go to the features with their category', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({});
    renderApp('/');
    await user.type(await findSearch(), 'bedrock');
    const categories = screen.getByRole('navigation', { name: 'Search result categories' });
    const category = within(categories).getByRole('button', { name: 'Features' });

    // Act
    await user.click(category);

    // Assert
    const features = screen.getByRole('region', { name: 'Features' });
    expect(category).toHaveAttribute('aria-current', 'true');
    expect(within(features).getAllByRole('option')[0]).toHaveAttribute('aria-selected', 'true');
  });

  it('should open a top feature of the service under the pointer', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ '/api/sns/subscriptions': { body: { subscriptions: [] } } });
    renderApp('/');
    await user.type(await findSearch(), 'pub/sub');
    expect(screen.queryByRole('heading', { name: 'Top features' })).not.toBeInTheDocument();
    await user.hover(screen.getByRole('option', { name: /^Simple Notification Service/ }));
    expect(screen.getByRole('heading', { name: 'Top features' })).toBeVisible();

    // Act
    await user.click(screen.getByRole('link', { name: 'Subscriptions' }));

    // Assert
    await waitFor(() => {
      expect(document.title).toBe('Subscriptions | Simple Notification Service | us-east-1');
    });
  });

  it('should keep a service that got a star for the Services menu', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({});
    renderApp('/');
    await user.type(await findSearch(), 'dynamodb');

    // Act
    await user.click(screen.getByRole('button', { name: "Add 'DynamoDB' to favorites" }));

    // Assert
    expect(screen.getByRole('button', { name: "Remove 'DynamoDB' from favorites" })).toBeVisible();
    expect(readFavoriteServiceIds()).toEqual(['dynamodb']);
  });

  it('should say so when nothing matches', async () => {
    const user = userEvent.setup();
    mockApi({});
    renderApp('/');

    await user.type(await findSearch(), 'no such thing');

    expect(await screen.findByText('No matching services or features')).toBeVisible();
    expect(screen.queryByRole('option')).not.toBeInTheDocument();
  });

  it('should close on Escape and keep the text, and clear it with the next one', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({});
    renderApp('/');
    const search = await findSearch();
    await user.type(search, 'sqs');

    // Act
    await user.keyboard('{Escape}');

    // Assert
    expect(search).toHaveAttribute('aria-expanded', 'false');
    expect(search).toHaveValue('sqs');
    expect(search).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(search).toHaveValue('');
  });

  it('should close when the focus or a click goes elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({});
    renderApp('/');
    const search = await findSearch();
    await user.type(search, 'sqs');

    // Act and assert
    await user.click(screen.getByRole('heading', { level: 1, name: 'Console Home' }));
    expect(search).toHaveAttribute('aria-expanded', 'false');
    await user.click(search);
    expect(search).toHaveAttribute('aria-expanded', 'true');
    await user.tab({ shift: true });
    expect(search).toHaveAttribute('aria-expanded', 'false');
  });

  it('should open with Alt+S from anywhere on the page, but not from a dialog', async () => {
    // Arrange
    mockApi({});
    renderApp('/');
    const search = await findSearch();
    const dialog = document.createElement('div');
    dialog.setAttribute('aria-modal', 'true');
    document.body.append(dialog);

    // Act and assert
    fireEvent.keyDown(dialog, { code: 'KeyS', altKey: true });
    expect(search).not.toHaveFocus();
    dialog.remove();
    fireEvent.keyDown(document.body, { code: 'KeyS', altKey: true });
    expect(search).toHaveFocus();
    expect(search).toHaveAttribute('aria-expanded', 'true');
  });
});

describe('topFeatures', () => {
  it('should name up to five pages of the side navigation without the home page', () => {
    for (const service of serviceRegistry) {
      const hrefs = topFeatures(service).map(({ href }) => href);
      expect(hrefs.length).toBeLessThanOrEqual(5);
      expect(hrefs).not.toContain(service.homePath);
    }
    expect(topFeatures(snsService).map(({ text }) => text)).toContain('Subscriptions');
  });
});

describe('searchConsole', () => {
  it.each(serviceRegistry.map((service) => [service.id, service] as const))(
    'should find %s first by every name that the console shows for it',
    (_id, service) => {
      for (const name of [service.name, service.fullName, service.documentTitleName]) {
        expect(searchConsole(name).services[0]?.id).toBe(service.id);
      }
    },
  );

  it.each([
    ['Elastic Compute Cloud', 'ec2'],
    ['Virtual Private Cloud', 'vpc'],
    ['Identity and Access Management', 'iam'],
    ['Simple Storage Service', 's3'],
    ['Relational Database Service', 'rds'],
  ])('should find a service first by "%s", what its short name stands for', (name, id) => {
    expect(searchConsole(name).services[0]?.id).toBe(id);
    expect(searchConsole(name).features[0]?.service.id).toBe(id);
  });

  it('should put features whose own name matches before those of a matching service', () => {
    const { features } = searchConsole('event');
    const nameMatches = features.map(({ text }) => /event/i.test(text));

    expect(nameMatches).toContain(true);
    expect(nameMatches).toContain(false);
    expect(nameMatches.lastIndexOf(true)).toBeLessThan(nameMatches.indexOf(false));
  });

  it('should not list the home page of another service as a feature', () => {
    const features = searchConsole('amazon bedrock').features;

    expect(features.map(({ text }) => text)).not.toContain('Amazon Bedrock');
  });

  it('should list a page that two services link to under both', () => {
    const features = searchConsole('elastic ips').features;

    expect(features.map(({ service }) => service.id).sort()).toEqual(['ec2', 'vpc']);
  });
});
