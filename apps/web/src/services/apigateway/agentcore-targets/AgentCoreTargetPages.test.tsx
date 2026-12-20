import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createApiSummary, createRestStage } from '../apigateway-test-data';
import type { AgentCoreTarget } from './agentcore-targets-types';

const TARGETS_API = '/api/apigateway/agentcore-targets';
const shopApi = createApiSummary('shop', 'REST');
const petsTarget: AgentCoreTarget = {
  gatewayId: 'tools-gw-a1b2',
  gatewayName: 'tools-gw',
  targetId: 'T1ARGET01',
  name: 'pets-tools',
  description: null,
  status: 'READY',
  statusReasons: [],
  restApiId: shopApi.id,
  stage: 'prod',
  toolFilters: [
    { path: '/pets', methods: ['GET', 'POST'] },
    { path: '/pets/*', methods: ['GET'] },
  ],
};

function mockTargetsApi() {
  return mockApi({
    [TARGETS_API]: { body: { targets: [petsTarget] } },
    [`${TARGETS_API}/gateways`]: {
      body: { gateways: [{ id: 'tools-gw-a1b2', name: 'tools-gw', status: 'READY' }] },
    },
    [`POST ${TARGETS_API}`]: { status: 201, body: { target: petsTarget } },
    [`DELETE ${TARGETS_API}/tools-gw-a1b2/T1ARGET01`]: { status: 204 },
    '/api/apigateway/apis': { body: { apis: [shopApi] } },
    [`/api/apigateway/rest-apis/${shopApi.id}/stages`]: {
      body: { stages: [createRestStage({ name: 'prod' })] },
    },
  });
}

describe('AgentCore targets page', () => {
  it('should list each target with its gateway, stage and tool filters', async () => {
    // Arrange
    mockTargetsApi();

    // Act
    renderApp('/apigateway/agentcore-targets');

    // Assert
    const row = (await screen.findByText('pets-tools')).closest('tr') as HTMLElement;
    expect(within(row).getByRole('link', { name: 'tools-gw' })).toHaveAttribute(
      'href',
      '/bedrock-agentcore/gateways/tools-gw-a1b2',
    );
    expect(within(row).getByRole('link', { name: shopApi.id })).toBeInTheDocument();
    expect(within(row).getByText('GET, POST /pets; GET /pets/*')).toBeInTheDocument();
    expect(within(row).getByText('Ready')).toBeInTheDocument();
  });

  it('should delete the selected target from its gateway', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockTargetsApi();
    renderApp('/apigateway/agentcore-targets');
    await user.click(await screen.findByRole('radio', { name: /pets-tools/ }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog');

    // Act
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Target pets-tools was deleted.')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      `${TARGETS_API}/tools-gw-a1b2/T1ARGET01`,
      expect.objectContaining({ method: 'DELETE' }),
    );
  });
});

describe('Create AgentCore target page', () => {
  it('should check every field, then add the stage to the gateway', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockTargetsApi();
    renderApp('/apigateway/agentcore-targets/create');
    await user.clear(await screen.findByRole('textbox', { name: 'Path 1' }));
    await user.type(screen.getByRole('textbox', { name: 'Path 1' }), 'pets');
    await user.click(screen.getByRole('button', { name: 'Create target' }));
    expect(await screen.findByText('Choose a gateway.')).toBeInTheDocument();
    expect(screen.getByText('Enter a target name.')).toBeInTheDocument();
    expect(screen.getByText('Choose a REST API.')).toBeInTheDocument();
    expect(
      screen.getByText('Enter a path that starts with /, such as /pets or /pets/*.'),
    ).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: /^Gateway/ }));
    await user.click(await screen.findByRole('option', { name: /tools-gw/ }));
    await user.type(screen.getByPlaceholderText('pets-tools'), 'pets-tools');
    expect(
      await screen.findByText('The gateway already has a target pets-tools.'),
    ).toBeInTheDocument();
    await user.type(screen.getByPlaceholderText('pets-tools'), '-2');
    await user.click(screen.getByRole('button', { name: /^API/ }));
    await user.click(await screen.findByRole('option', { name: /shop/ }));
    await user.click(screen.getByRole('button', { name: /^Stage/ }));
    await user.click(await screen.findByRole('option', { name: 'prod' }));
    await user.clear(screen.getByRole('textbox', { name: 'Path 1' }));
    await user.type(screen.getByRole('textbox', { name: 'Path 1' }), '/pets/*');
    await user.click(screen.getByRole('button', { name: 'Create target' }));

    // Assert
    expect(await screen.findByText('Successfully created target pets-tools.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', TARGETS_API)).toEqual([
      {
        gatewayId: 'tools-gw-a1b2',
        name: 'pets-tools-2',
        restApiId: shopApi.id,
        stage: 'prod',
        toolFilters: [{ path: '/pets/*', methods: ['GET'] }],
      },
    ]);
  });
});
