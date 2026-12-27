import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { serviceRegistry } from '../services/registry';
import { mockApi, renderApp } from '../test/test-utils';
import { searchConsole } from './search-results';

function findSearch() {
  return screen.findByRole('combobox', { name: 'Search services and features' });
}

/** Cloudscape reads the key code, which user-event leaves out. */
function pressEnter(input: HTMLElement): void {
  fireEvent.keyDown(input, { key: 'Enter', keyCode: 13 });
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

  it('should open the first result on Enter without a highlighted option', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ '/api/lambda/functions': { body: { functions: [] } } });
    renderApp('/');
    const search = await findSearch();

    // Act
    await user.type(search, 'lambda');
    pressEnter(search);

    // Assert
    await waitFor(() => {
      expect(document.title).toMatch(/\| Lambda \| us-east-1$/);
    });
    expect(search).toHaveValue('');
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
      pressEnter(search);

      // Assert
      expect(document.title).toBe(title);
      expect(screen.getByRole('heading', { level: 1, name: 'Console Home' })).toBeInTheDocument();
      expect(search).toHaveValue(typed);
    },
  );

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

  it('should list a page that two services link to under both', () => {
    const features = searchConsole('elastic ips').features;

    expect(features.map(({ service }) => service.id).sort()).toEqual(['ec2', 'vpc']);
  });
});
