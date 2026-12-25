import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { serviceRegistry } from '../services/registry';
import { mockApi, renderApp } from '../test/test-utils';
import { searchConsole } from './search-results';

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
    expect(await screen.findByText('Services (1)')).toBeInTheDocument();
    expect(screen.getByText(/^Features \(\d+\)$/)).toBeInTheDocument();
    expect(screen.getByText('SQS feature')).toBeInTheDocument();
  });

  it('should open the page of a feature', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ '/api/sns/subscriptions': { body: { subscriptions: [] } } });
    renderApp('/');
    const search = await findSearch();
    await user.type(search, 'sns subscriptions');

    // Act
    await user.click(await screen.findByRole('option', { name: /Subscriptions/ }));

    // Assert
    await waitFor(() => {
      expect(document.title).toBe('Subscriptions | Simple Notification Service | us-east-1');
    });
    expect(search).toHaveValue('');
  });

  it('should open the home page of a service', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ '/api/sqs/queues': { body: { queues: [] } } });
    renderApp('/');
    await user.type(await findSearch(), 'SQS Managed');

    // Act
    await user.click(await screen.findByRole('option', { name: /Amazon SQS/ }));

    // Assert
    expect(await screen.findByText('No queues')).toBeInTheDocument();
  });

  it('should list only the services while nothing is typed', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({});
    renderApp('/');

    // Act
    await user.click(await findSearch());

    // Assert
    expect(await screen.findByText(`Services (${serviceRegistry.length})`)).toBeInTheDocument();
    expect(screen.queryByText(/^Features/)).not.toBeInTheDocument();
  });

  it('should say how many features it leaves out of a long list', async () => {
    const user = userEvent.setup();
    mockApi({});
    renderApp('/');

    await user.type(await findSearch(), 'e');

    expect(await screen.findByText(/^Features \(first 20 of \d+\)$/)).toBeInTheDocument();
  });

  it('should say so when nothing matches', async () => {
    const user = userEvent.setup();
    mockApi({});
    renderApp('/');

    await user.type(await findSearch(), 'no such thing');

    expect(await screen.findByText('No matching services or features')).toBeInTheDocument();
  });
});

describe('searchConsole', () => {
  it('should put features whose own name matches before those of a matching service', () => {
    const { features } = searchConsole('event');
    const nameMatches = features.map(({ text }) => /event/i.test(text));

    expect(nameMatches).toContain(true);
    expect(nameMatches).toContain(false);
    expect(nameMatches.lastIndexOf(true)).toBeLessThan(nameMatches.indexOf(false));
  });

  it('should list a page that two services link to under both', () => {
    const features = searchConsole('elastic ips').features;

    expect(features.map(({ service }) => service.id).sort()).toEqual(['ec2', 'vpc']);
  });
});
