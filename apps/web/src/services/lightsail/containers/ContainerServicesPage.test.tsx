import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  CONTAINER_SERVICES_API,
  containerCatalogRoutes,
  containerServiceApi,
  testContainerService,
} from './containers-test-data';

const PAGE_PATH = '/lightsail/containers';
const FILTER_LABEL = 'Filter by name, location, tag, or type';

const web = testContainerService({ tags: [{ key: 'team', value: 'web' }] });
const worker = testContainerService({
  name: 'lc-ls-cs-worker',
  power: 'nano',
  scale: 3,
  state: 'DISABLED',
  isDisabled: true,
});

function cardOf(link: HTMLElement): HTMLElement {
  const card = link.closest('li');
  if (!card) throw new Error('No card');
  return card;
}

describe('ContainerServicesPage', () => {
  it('should show the captured empty state without container services', async () => {
    // Arrange
    mockApi({
      ...containerCatalogRoutes,
      [CONTAINER_SERVICES_API]: { body: { containerServices: [] } },
    });

    // Act
    renderApp(PAGE_PATH);

    // Assert
    expect(await screen.findByText('You have no container services right now.')).toBeVisible();
    expect(
      screen.getByText(
        /A container service is a compute resource to which you can deploy containers/,
      ),
    ).toBeVisible();
    expect(screen.getByRole('link', { name: 'Create container service' })).toHaveAttribute(
      'href',
      '/lightsail/containers/create',
    );
    expect(screen.getByRole('searchbox', { name: FILTER_LABEL })).toBeInTheDocument();
  });

  it('should show a card per service with its capacity, location, state and public domain', async () => {
    // Arrange
    mockApi({
      ...containerCatalogRoutes,
      [CONTAINER_SERVICES_API]: { body: { containerServices: [web, worker] } },
    });

    // Act
    renderApp(PAGE_PATH);

    // Assert
    const link = await screen.findByRole('link', { name: web.name });
    expect(link).toHaveAttribute('href', `/lightsail/containers/${web.name}`);
    const card = cardOf(link);
    expect(await within(card).findByText('Micro (1 GB RAM, 0.25 vCPUs) × 1 node')).toBeVisible();
    expect(within(card).getByText('Virginia (us-east-1)')).toBeVisible();
    expect(within(card).getByText('Running')).toBeVisible();
    expect(within(card).getByText(web.url ?? '')).toBeVisible();
    const workerCard = cardOf(screen.getByRole('link', { name: worker.name }));
    expect(within(workerCard).getByText('Nano (512 MB RAM, 0.25 vCPUs) × 3 nodes')).toBeVisible();
    expect(within(workerCard).getByText('Disabled')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Create container service' })).toBeEnabled();
  });

  it('should filter the cards by tag and by resource type', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...containerCatalogRoutes,
      [CONTAINER_SERVICES_API]: { body: { containerServices: [web, worker] } },
    });
    renderApp(PAGE_PATH);
    await screen.findByRole('link', { name: web.name });
    const filter = screen.getByRole('searchbox', { name: FILTER_LABEL });

    // Act
    await user.type(filter, 'team: web');

    // Assert
    expect(screen.getByRole('link', { name: web.name })).toBeVisible();
    expect(screen.queryByRole('link', { name: worker.name })).not.toBeInTheDocument();

    // Act
    await user.clear(filter);
    await user.type(filter, 'container service');

    // Assert
    expect(screen.getByRole('link', { name: web.name })).toBeVisible();
    expect(screen.getByRole('link', { name: worker.name })).toBeVisible();
  });

  it('should enable a disabled service from its card menu', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...containerCatalogRoutes,
      [CONTAINER_SERVICES_API]: { body: { containerServices: [web, worker] } },
      [`PATCH ${containerServiceApi(worker.name)}`]: { status: 204 },
    });
    renderApp(PAGE_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: `Actions for ${worker.name}` }));
    await user.click(await screen.findByRole('menuitem', { name: 'Enable' }));

    // Assert
    expect(await screen.findByText(`Enabling ${worker.name}.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', containerServiceApi(worker.name))).toEqual([
      { isDisabled: false },
    ]);
  });

  it('should delete a service from its card menu after confirming', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...containerCatalogRoutes,
      [CONTAINER_SERVICES_API]: { body: { containerServices: [web] } },
      [`DELETE ${containerServiceApi(web.name)}`]: { status: 204 },
    });
    renderApp(PAGE_PATH);
    await user.click(await screen.findByRole('button', { name: `Actions for ${web.name}` }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: `Delete ${web.name}?` });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(`Deleted the container service ${web.name}.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', containerServiceApi(web.name))).toHaveLength(1);
  });
});
