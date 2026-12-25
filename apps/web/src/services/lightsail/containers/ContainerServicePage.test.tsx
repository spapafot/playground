import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  CONTAINER_SERVICES_API,
  containerCatalogRoutes,
  containerServiceApi,
  SERVICE_NAME,
  testContainerService,
  testDeployment,
} from './containers-test-data';
import type { ContainerServiceDetail } from './containers-types';

const PAGE_PATH = `/lightsail/containers/${SERVICE_NAME}`;

function pageRoutes(
  service: ContainerServiceDetail = testContainerService(),
  extra: Parameters<typeof mockApi>[0] = {},
) {
  return {
    ...containerCatalogRoutes,
    [containerServiceApi()]: { body: { containerService: service } },
    [containerServiceApi(SERVICE_NAME, '/deployments')]: {
      body: {
        deployments: [
          testDeployment({ version: 2 }),
          testDeployment({ version: 1, state: 'INACTIVE', createdAt: '2026-11-21T13:50:00.000Z' }),
        ],
      },
    },
    [CONTAINER_SERVICES_API]: { body: { containerServices: [service] } },
    ...extra,
  };
}

describe('ContainerServicePage', () => {
  it('should show the header, the summary and the current deployment', async () => {
    // Arrange
    mockApi(pageRoutes());

    // Act
    renderApp(PAGE_PATH);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: SERVICE_NAME })).toBeVisible();
    expect(await screen.findAllByText('Micro (1 GB RAM, 0.25 vCPUs) × 1 node')).toHaveLength(2);
    expect(screen.getByText('$10 USD per month')).toBeVisible();
    expect(
      screen.getByText(
        `https://127.0.0.1:9297/lightsail-container-service/us-east-1/${SERVICE_NAME}/abc123`,
      ),
    ).toBeVisible();
    expect(screen.getByText(`${SERVICE_NAME}.service.local`)).toBeVisible();
    expect(screen.getByText('No container runtime in the emulator')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Disable' })).toBeEnabled();
    expect(screen.getByText('nginx -g "daemon off;"')).toBeVisible();
    expect(screen.getByText('MODE=prod')).toBeVisible();
    expect(screen.getByText('80 (HTTP), 443 (HTTPS)')).toBeVisible();
    expect(screen.getByText('/health')).toBeVisible();
    expect(screen.getByText('200-299')).toBeVisible();
    const versions = await screen.findByRole('table');
    expect(within(versions).getByText('Version 2')).toBeVisible();
    expect(within(versions).getByText('Inactive')).toBeVisible();
  });

  it('should deploy a modified copy of the current deployment', async () => {
    // Arrange
    const user = userEvent.setup();
    const deploymentsApi = containerServiceApi(SERVICE_NAME, '/deployments');
    const fetchMock = mockApi(
      pageRoutes(testContainerService(), {
        [`POST ${deploymentsApi}`]: {
          status: 201,
          body: {
            containerService: testContainerService({
              state: 'DEPLOYING',
              nextDeployment: testDeployment({ version: 2, state: 'ACTIVATING' }),
            }),
          },
        },
      }),
    );
    renderApp(PAGE_PATH);
    await user.click(await screen.findByRole('button', { name: 'Modify your deployment' }));
    const image = screen.getByRole('textbox', { name: 'Image' });
    expect(image).toHaveValue('nginx:latest');
    await user.clear(image);
    await user.type(image, 'nginx:1.27');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save and deploy' }));

    // Assert
    expect(await screen.findByText(`Deploying version 2 of ${SERVICE_NAME}.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', deploymentsApi)).toEqual([
      {
        containers: {
          web: {
            image: 'nginx:1.27',
            command: ['nginx', '-g', 'daemon off;'],
            environment: { MODE: 'prod' },
            ports: { '80': 'HTTP', '443': 'HTTPS' },
          },
        },
        publicEndpoint: {
          containerName: 'web',
          containerPort: 80,
          healthCheck: {
            path: '/health',
            successCodes: '200-299',
            healthyThreshold: 3,
            unhealthyThreshold: 2,
            timeoutSeconds: 2,
            intervalSeconds: 5,
          },
        },
        loadedVersion: 1,
      },
    ]);
  });

  it('should keep the typed deployment when another version was deployed meanwhile', async () => {
    // Arrange
    const user = userEvent.setup();
    const deploymentsApi = containerServiceApi(SERVICE_NAME, '/deployments');
    const deployedElsewhere = testDeployment({ version: 2 });
    if (deployedElsewhere.publicEndpoint?.healthCheck) {
      deployedElsewhere.publicEndpoint.healthCheck = {
        ...deployedElsewhere.publicEndpoint.healthCheck,
        intervalSeconds: 60,
      };
    }
    const changedService = testContainerService({ currentDeployment: deployedElsewhere });
    const fetchMock = mockApi(
      pageRoutes(
        testContainerService(),
        changedElsewhere({
          read: containerServiceApi(),
          save: `POST ${deploymentsApi}`,
          before: { containerService: testContainerService() },
          after: { containerService: changedService },
          saved: { status: 201, body: { containerService: changedService } },
        }),
      ),
    );
    renderApp(PAGE_PATH);
    await user.click(await screen.findByRole('button', { name: 'Modify your deployment' }));
    const image = screen.getByRole('textbox', { name: 'Image' });
    await user.clear(image);
    await user.type(image, 'nginx:1.27');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save and deploy' }));

    // Assert
    expect(
      await screen.findByText('The deployment changed since you opened this page'),
    ).toBeVisible();
    expect(screen.getByText(/without what version 2 changed/)).toBeVisible();
    expect(image).toHaveValue('nginx:1.27');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save and deploy' }));

    // Assert
    expect(await screen.findByText(`Deploying ${SERVICE_NAME}.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', deploymentsApi)).toMatchObject([
      { loadedVersion: 1 },
      {
        loadedVersion: 2,
        containers: { web: { image: 'nginx:1.27' } },
        publicEndpoint: { healthCheck: { intervalSeconds: 60 } },
      },
    ]);
  });

  it('should start from the deployment that a disabled service holds back', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      pageRoutes(
        testContainerService({
          state: 'DISABLED',
          isDisabled: true,
          currentDeployment: null,
          currentDeploymentVersion: null,
          nextDeployment: testDeployment({ version: 1, state: 'ACTIVATING' }),
        }),
      ),
    );
    renderApp(PAGE_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Modify your deployment' }));

    // Assert
    expect(screen.getByRole('textbox', { name: 'Image' })).toHaveValue('nginx:latest');
  });

  it('should offer the first deployment to a service without one', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      pageRoutes(
        testContainerService({
          state: 'READY',
          currentDeployment: null,
          currentDeploymentVersion: null,
        }),
        { [containerServiceApi(SERVICE_NAME, '/deployments')]: { body: { deployments: [] } } },
      ),
    );
    renderApp(PAGE_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create your first deployment' }));

    // Assert
    expect(screen.getByRole('heading', { name: 'Create your first deployment' })).toBeVisible();
    expect(screen.getByRole('textbox', { name: 'Container name' })).toHaveValue('');
  });

  it('should save a new power and scale from the Capacity tab', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      pageRoutes(testContainerService(), { [`PATCH ${containerServiceApi()}`]: { status: 204 } }),
    );
    renderApp(`${PAGE_PATH}?tab=capacity`);
    await user.click(await screen.findByRole('radio', { name: /Small/ }));
    fireEvent.change(screen.getByRole('slider', { name: 'Scale' }), { target: { value: '2' } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(`Changing the capacity of ${SERVICE_NAME}.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', containerServiceApi())).toEqual([
      { power: 'small', scale: 2 },
    ]);
  });

  it('should send only the power when the scale was changed elsewhere meanwhile', async () => {
    // Arrange
    const user = userEvent.setup();
    let scale = 1;
    const fetchMock = mockApi(
      pageRoutes(testContainerService(), {
        [containerServiceApi()]: () => ({
          body: { containerService: testContainerService({ scale }) },
        }),
        [`PATCH ${containerServiceApi()}`]: () => {
          // The first save fails, and the page then reads the new scale
          const isFirst = scale === 1;
          scale = 3;
          return isFirst
            ? { status: 400, body: errorBody('InvalidInputException', 'Not now') }
            : { status: 204 };
        },
      }),
    );
    renderApp(`${PAGE_PATH}?tab=capacity`);
    await user.click(await screen.findByRole('radio', { name: /Small/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Not now')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(`Changing the capacity of ${SERVICE_NAME}.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', containerServiceApi())).toEqual([
      { power: 'small' },
      { power: 'small' },
    ]);
  });

  it('should disable the service from the header', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      pageRoutes(testContainerService(), { [`PATCH ${containerServiceApi()}`]: { status: 204 } }),
    );
    renderApp(PAGE_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Disable' }));

    // Assert
    expect(await screen.findByText(`Disabling ${SERVICE_NAME}.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', containerServiceApi())).toEqual([
      { isDisabled: true },
    ]);
  });

  it('should delete the service from the Delete tab and return to the list', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      pageRoutes(testContainerService(), {
        [`DELETE ${containerServiceApi()}`]: { status: 204 },
        [CONTAINER_SERVICES_API]: { body: { containerServices: [] } },
      }),
    );
    renderApp(`${PAGE_PATH}?tab=delete`);
    await user.click(await screen.findByRole('button', { name: 'Delete container service' }));
    const dialog = await screen.findByRole('dialog', {
      name: `Delete container service ${SERVICE_NAME}?`,
    });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(`Deleted the container service ${SERVICE_NAME}.`)).toBeVisible();
    expect(await screen.findByText('You have no container services right now.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', containerServiceApi())).toHaveLength(1);
  });

  it('should say when the service does not exist', async () => {
    // Arrange
    mockApi({
      ...containerCatalogRoutes,
      [containerServiceApi()]: {
        status: 404,
        body: errorBody(
          'NotFoundException',
          `The specified resource ${SERVICE_NAME} does not exist`,
        ),
      },
    });

    // Act
    renderApp(PAGE_PATH);

    // Assert
    expect(await screen.findByText('Container service not found')).toBeVisible();
    expect(screen.getByRole('link', { name: 'View container services' })).toHaveAttribute(
      'href',
      '/lightsail/containers',
    );
  });
});
