import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  CONTAINER_SERVICES_API,
  containerCatalogRoutes,
  containerServiceApi,
  testContainerService,
} from './containers-test-data';

const PAGE_PATH = '/lightsail/containers/create';

function createRoutes(existing = [testContainerService({ name: 'container-service-1' })]) {
  return {
    ...containerCatalogRoutes,
    [CONTAINER_SERVICES_API]: { body: { containerServices: existing } },
    [`POST ${CONTAINER_SERVICES_API}`]: {
      status: 201,
      body: { containerService: testContainerService({ name: 'lc-ls-cs-new', state: 'PENDING' }) },
    },
    [containerServiceApi('lc-ls-cs-new')]: {
      body: { containerService: testContainerService({ name: 'lc-ls-cs-new', state: 'PENDING' }) },
    },
    [containerServiceApi('lc-ls-cs-new', '/deployments')]: { body: { deployments: [] } },
  };
}

async function openSelect(user: ReturnType<typeof userEvent.setup>, name: RegExp) {
  await user.click(screen.getByRole('button', { name }));
  return within(screen.getByRole('listbox'));
}

describe('CreateContainerServicePage', () => {
  it('should show the captured form with Micro, one node and the next free name', async () => {
    // Arrange
    mockApi(createRoutes());

    // Act
    renderApp(PAGE_PATH);

    // Assert
    expect(
      await screen.findByText(
        'You are creating this container service in Virginia, all zones (us-east-1)',
      ),
    ).toBeVisible();
    expect(screen.getByRole('radio', { name: /Micro/ })).toBeChecked();
    expect(
      screen.getAllByText('Your container service will cost $ 10 USD per month.'),
    ).toHaveLength(2);
    expect(screen.getByText('Micro (1 GB RAM, 0.25 vCPUs) × 1 node')).toBeVisible();
    expect(screen.getByRole('textbox', { name: 'Container service name' })).toHaveValue(
      'container-service-2',
    );
    expect(
      screen.getByText(
        'https://127.0.0.1:9297/lightsail-container-service/us-east-1/container-service-2/<id>',
      ),
    ).toBeVisible();
    expect(
      screen.getByText(
        'It might take a few minutes for your container service to be available for use.',
      ),
    ).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Change AWS Region' })).not.toBeInTheDocument();
  });

  it('should create a service with the chosen power and scale and open its page', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(createRoutes());
    renderApp(PAGE_PATH);
    await user.click(await screen.findByRole('radio', { name: /Small/ }));
    fireEvent.change(screen.getByRole('slider', { name: 'Scale' }), { target: { value: '3' } });
    const name = screen.getByRole('textbox', { name: 'Container service name' });
    await user.clear(name);
    await user.type(name, 'lc-ls-cs-new');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create container service' }));

    // Assert
    expect(await screen.findByText('Created the container service lc-ls-cs-new.')).toBeVisible();
    expect(await screen.findByRole('heading', { level: 1, name: 'lc-ls-cs-new' })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', CONTAINER_SERVICES_API)).toEqual([
      { serviceName: 'lc-ls-cs-new', power: 'small', scale: 3, tags: [] },
    ]);
  });

  it('should update the summary when the power and scale change', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(createRoutes());
    renderApp(PAGE_PATH);

    // Act
    await user.click(await screen.findByRole('radio', { name: /Xlarge/ }));
    fireEvent.change(screen.getByRole('slider', { name: 'Scale' }), { target: { value: '20' } });

    // Assert
    expect(screen.getByText('Xlarge (8 GB RAM, 4 vCPUs) × 20 nodes')).toBeVisible();
    expect(
      screen.getAllByText('Your container service will cost $ 3,200 USD per month.'),
    ).toHaveLength(2);
  });

  it('should send the first deployment set up in the form', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(createRoutes());
    renderApp(PAGE_PATH);
    await user.click(await screen.findByRole('button', { name: 'Set up deployment' }));
    await user.type(screen.getByRole('textbox', { name: 'Container name' }), 'web');
    await user.type(screen.getByRole('textbox', { name: 'Image' }), 'nginx:latest');
    fireEvent.change(screen.getByRole('textbox', { name: 'Launch command - optional' }), {
      target: { value: 'nginx -g "daemon off;"' },
    });
    await user.click(screen.getByRole('button', { name: 'Add environment variable' }));
    await user.type(screen.getByRole('textbox', { name: 'Key' }), 'MODE');
    await user.type(screen.getByRole('textbox', { name: 'Value' }), 'prod');
    await user.click(screen.getByRole('button', { name: 'Add open port' }));
    await user.type(screen.getByRole('spinbutton', { name: 'Port' }), '80');
    await user.click((await openSelect(user, /^Container/)).getByRole('option', { name: 'web' }));
    const name = screen.getByRole('textbox', { name: 'Container service name' });
    await user.clear(name);
    await user.type(name, 'lc-ls-cs-new');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create container service' }));

    // Assert
    expect(await screen.findByText('Created the container service lc-ls-cs-new.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', CONTAINER_SERVICES_API)).toEqual([
      {
        serviceName: 'lc-ls-cs-new',
        power: 'micro',
        scale: 1,
        tags: [],
        deployment: {
          containers: {
            web: {
              image: 'nginx:latest',
              command: ['nginx', '-g', 'daemon off;'],
              environment: { MODE: 'prod' },
              ports: { '80': 'HTTP' },
            },
          },
          publicEndpoint: {
            containerName: 'web',
            containerPort: 80,
            healthCheck: { path: '/', successCodes: '200-499' },
          },
        },
      },
    ]);
  });

  it('should refuse an upper-case name and an incomplete deployment', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(createRoutes());
    renderApp(PAGE_PATH);
    await user.click(await screen.findByRole('button', { name: 'Set up deployment' }));
    const name = screen.getByRole('textbox', { name: 'Container service name' });
    await user.clear(name);
    await user.type(name, 'My-Service');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create container service' }));

    // Assert
    expect(
      screen.getAllByText(
        'Use lower-case letters, numbers and hyphens; start and end with a letter or number.',
      ),
    ).toHaveLength(1);
    expect(screen.getByText('Enter a container name.')).toBeVisible();
    expect(screen.getByText('Enter an image, for example nginx:latest.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', CONTAINER_SERVICES_API)).toHaveLength(0);
  });
});
