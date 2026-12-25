import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { NETWORK_ROUTES } from '../runtime/runtime-test-data';
import {
  CAPACITY_API,
  createProvider,
  INSTANCE_TYPES,
  OPERATOR_ROLE_ARN,
  PROVIDER_ID,
} from './capacity-test-data';

type MockRoutes = Parameters<typeof mockApi>[0];

const PAGE = '/bedrock-agentcore/capacity-providers';
const DETAILS_PAGE = `${PAGE}/${PROVIDER_ID}`;
const SERVICE_ROLES = '/api/bedrock-agentcore/service-roles';
const NO_INSTANCES = /starts no EC2 instances/;

function providerRoutes(overrides: MockRoutes = {}): MockRoutes {
  return {
    ...NETWORK_ROUTES,
    [CAPACITY_API.providers]: { body: { capacityProviders: [createProvider()] } },
    [CAPACITY_API.provider]: { body: { capacityProvider: createProvider() } },
    [CAPACITY_API.agentVersions]: {
      body: { agentVersions: [{ agentId: 'lc_agent-abcdefghij', version: '1', status: 'READY' }] },
    },
    [CAPACITY_API.instanceTypes]: { body: INSTANCE_TYPES },
    [SERVICE_ROLES]: {
      body: {
        roles: [
          {
            name: 'lc-operator',
            arn: OPERATOR_ROLE_ARN,
            servicePrincipals: ['bedrock-agentcore.amazonaws.com'],
            createdAt: null,
          },
        ],
      },
    },
    ...overrides,
  };
}

const button = (name: string) => screen.getByRole('button', { name });
const textbox = (name: RegExp) => screen.getByRole('textbox', { name });

async function selectProvider(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.click(await screen.findByRole('radio', { name: 'Select lc_gpu' }));
}

describe('CapacityProvidersPage', () => {
  it('should list the capacity providers and say that no instance starts', async () => {
    mockApi(providerRoutes());
    renderApp(PAGE);
    const link = await screen.findByRole('link', { name: 'lc_gpu' });
    expect(link).toHaveAttribute('href', DETAILS_PAGE);
    expect(screen.getByText('Ready')).toBeVisible();
    expect(screen.getByText(NO_INSTANCES)).toBeVisible();
    expect(document.title).toBe('Capacity providers | Amazon Bedrock AgentCore | us-east-1');
  });

  it('should name the agents that stand in the way of a deletion', async () => {
    const user = userEvent.setup();
    mockApi(providerRoutes());
    renderApp(PAGE);
    await selectProvider(user);
    await user.click(button('Delete'));
    const dialog = within(await screen.findByRole('dialog', { name: 'Delete capacity provider' }));
    expect(await dialog.findByText(/agents use it: lc_agent-abcdefghij\./)).toBeVisible();
    expect(dialog.getByText(new RegExp(`Its ID is ${PROVIDER_ID}`))).toBeVisible();
  });

  it('should edit the description, also after it was changed elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const after = createProvider({ description: 'Theirs' });
    const fetchMock = mockApi(
      providerRoutes(
        changedElsewhere({
          read: CAPACITY_API.provider,
          save: `PATCH ${CAPACITY_API.provider}`,
          before: { capacityProvider: createProvider() },
          after: { capacityProvider: after },
          saved: { status: 200, body: { capacityProvider: after } },
        }),
      ),
    );
    renderApp(PAGE);
    await selectProvider(user);
    await user.click(button('Edit'));
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit capacity provider' }));
    const description = await dialog.findByRole('textbox');
    const save = () => user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Act
    await user.clear(description);
    await user.type(description, 'Mine');
    await save();
    expect(await dialog.findByText('Description: Theirs')).toBeVisible();
    await save();

    // Assert
    expect(await screen.findByText('Capacity provider lc_gpu updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', CAPACITY_API.provider)).toEqual([
      { description: 'Mine', loaded: { description: 'For the shop' } },
      { description: 'Mine', loaded: { description: 'Theirs' } },
    ]);
  });
});

describe('CapacityProviderDetailsPage', () => {
  it('should show the infrastructure, the volumes and the agent versions', async () => {
    mockApi(providerRoutes());
    renderApp(DETAILS_PAGE);
    expect(await screen.findByText('Linux (x86_64)')).toBeVisible();
    const crumbs = within(screen.getByRole('navigation', { name: 'Breadcrumbs' }));
    // Cloudscape draws the crumbs a second time to measure them
    expect((await crumbs.findAllByText('lc_gpu'))[0]).toBeInTheDocument();
    expect(screen.getByText('10 minutes')).toBeVisible();
    expect(screen.getByRole('row', { name: /data 20 GiB gp3/ })).toBeVisible();
    expect(screen.getByText(/does not show: monitoring\./)).toBeVisible();
    expect(await screen.findByRole('link', { name: 'lc_agent-abcdefghij' })).toHaveAttribute(
      'href',
      '/bedrock-agentcore/agents/lc_agent-abcdefghij',
    );
  });
});

describe('CreateCapacityProviderPage', () => {
  it('should offer the instance types of the operating system and create one', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      providerRoutes({
        [`POST ${SERVICE_ROLES}`]: { status: 201, body: { role: { arn: OPERATOR_ROLE_ARN } } },
        [`POST ${CAPACITY_API.providers}`]: {
          status: 201,
          body: { capacityProvider: createProvider() },
        },
      }),
    );
    renderApp(`${PAGE}/create`);
    await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'lc_gpu');

    // Act
    await user.click(button('Create capacity provider'));
    expect(screen.getByText('Choose at least one instance type.')).toBeVisible();
    await user.click(screen.getByRole('radio', { name: 'Linux (x86_64)' }));
    await user.click(screen.getByRole('button', { name: /Allowed instance types/ }));
    await user.click(await screen.findByRole('option', { name: /m5\.large/ }));
    expect(screen.queryByRole('option', { name: /m7g\.large/ })).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: /^VPC/ }));
    await user.click(await screen.findByRole('option', { name: /vpc-a/ }));
    await user.click(screen.getByRole('button', { name: /Subnets/ }));
    await user.click(await screen.findByRole('option', { name: /subnet-0a/ }));
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: /Security groups/ }));
    await user.click(await screen.findByRole('option', { name: /sg-0a/ }));
    await user.keyboard('{Escape}');
    await user.click(button('Add volume'));
    await user.type(screen.getByPlaceholderText('data'), 'data');
    await user.type(screen.getByPlaceholderText('20'), '20');
    await user.type(textbox(/^Maximum lifetime/), '7200');
    await user.click(button('Create capacity provider'));

    // Assert
    expect(await screen.findByText('Capacity provider lc_gpu is being created.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', CAPACITY_API.providers)).toEqual([
      {
        name: 'lc_gpu',
        operatorRoleArn: OPERATOR_ROLE_ARN,
        operatingSystem: 'LINUX_X86_64',
        instanceTypes: ['m5.large'],
        subnetIds: ['subnet-0a'],
        securityGroupIds: ['sg-0a'],
        volumes: [{ name: 'data', sizeGiB: 20, volumeType: 'gp3' }],
        maxLifetimeSeconds: 7200,
      },
    ]);
  });

  it('should duplicate a capacity provider with the settings that the form does not have', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      providerRoutes({
        [`POST ${CAPACITY_API.providers}`]: {
          status: 201,
          body: { capacityProvider: createProvider({ name: 'lc_gpu_copy' }) },
        },
      }),
    );
    renderApp(PAGE);
    await selectProvider(user);

    // Act
    await user.click(button('Duplicate'));
    await waitFor(() => expect(textbox(/^Name/)).toHaveValue('lc_gpu_copy'));
    expect(screen.getByText(/also gets the settings of lc_gpu .*: monitoring\./)).toBeVisible();
    await user.click(button('Create capacity provider'));

    // Assert
    expect(await screen.findByText(/lc_gpu_copy is being created\./)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', CAPACITY_API.providers)).toEqual([
      {
        name: 'lc_gpu_copy',
        description: 'For the shop',
        operatorRoleArn: OPERATOR_ROLE_ARN,
        operatingSystem: 'LINUX_X86_64',
        instanceTypes: ['m5.*'],
        subnetIds: ['subnet-0a'],
        securityGroupIds: ['sg-0a'],
        rootVolumeFreeSpaceGiB: 30,
        volumes: [{ name: 'data', sizeGiB: 20, volumeType: 'gp3' }],
        idleInstanceTimeoutSeconds: 600,
        duplicateOf: PROVIDER_ID,
      },
    ]);
  });
});
