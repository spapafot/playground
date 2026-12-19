import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createGroupSummary,
  createRoleDetail,
  createRoleSummary,
  createUserSummary,
  iamApiUrls,
} from '../iam-test-data';
import type { SimulationResult } from './policy-simulator-api';

const SIMULATOR_PATH = '/iam/policy-simulator';
const SIMULATIONS_URL = '/api/iam/policy-simulator/simulations';
const CONTEXT_KEYS_URL = '/api/iam/policy-simulator/context-keys';
const developer = createUserSummary('developer');
const ordersRole = createRoleSummary('orders-role');

function result(overrides: Partial<SimulationResult>): SimulationResult {
  return {
    action: 'sqs:SendMessage',
    resource: '*',
    decision: 'allowed',
    matchedPolicies: [],
    missingContextValues: [],
    allowedByPermissionsBoundary: null,
    ...overrides,
  };
}

function mockSimulatorApi(extraRoutes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [iamApiUrls.users]: { body: { users: [developer] } },
    [iamApiUrls.groups]: { body: { groups: [createGroupSummary('readers')] } },
    [iamApiUrls.roles]: { body: { roles: [ordersRole] } },
    ...extraRoutes,
  });
}

describe('PolicySimulatorPage', () => {
  describe('when simulating an identity', () => {
    it('should simulate the identity from the URL and show each decision', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockSimulatorApi({
        [`POST ${SIMULATIONS_URL}`]: {
          body: {
            results: [
              result({ matchedPolicies: ['AmazonSQSFullAccess'] }),
              result({ action: 'sqs:DeleteQueue', decision: 'explicitDeny' }),
              result({
                action: 'sns:Publish',
                decision: 'implicitDeny',
                missingContextValues: ['aws:SourceIp'],
              }),
            ],
          },
        },
      });
      renderApp(`${SIMULATOR_PATH}?identity=${encodeURIComponent(developer.arn)}`);
      expect(await screen.findByText('developer')).toBeVisible();

      // Act
      await user.type(
        screen.getByRole('textbox', { name: 'Actions' }),
        'sqs:SendMessage\nsqs:DeleteQueue\nsns:Publish',
      );
      await user.click(screen.getByRole('button', { name: 'Run simulation' }));

      // Assert
      const table = await screen.findByRole('table');
      expect(await within(table).findByText('Allowed')).toBeVisible();
      expect(within(table).getByText('Explicitly denied')).toBeVisible();
      expect(within(table).getByText('Implicitly denied')).toBeVisible();
      expect(within(table).getByText('AmazonSQSFullAccess')).toBeVisible();
      expect(within(table).getByText('aws:SourceIp')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', SIMULATIONS_URL)).toEqual([
        {
          source: { type: 'principal', arn: developer.arn },
          actions: ['sqs:SendMessage', 'sqs:DeleteQueue', 'sns:Publish'],
          resources: [],
          contextEntries: [],
        },
      ]);
    });

    it('should ask for an identity and actions before simulating', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockSimulatorApi();
      renderApp(SIMULATOR_PATH);
      await screen.findByRole('heading', { level: 1, name: 'Policy simulator' });

      // Act
      await user.type(screen.getByRole('textbox', { name: 'Actions' }), 'SendMessage');
      await user.click(screen.getByRole('button', { name: 'Run simulation' }));

      // Assert
      expect(await screen.findByText('Choose a user, user group, or role.')).toBeVisible();
      expect(
        screen.getByText(
          '"SendMessage" is not an action. Use the form service:action, for example s3:GetObject.',
        ),
      ).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', SIMULATIONS_URL)).toEqual([]);
    });

    it('should report a simulation the API refuses', async () => {
      // Arrange
      const user = userEvent.setup();
      mockSimulatorApi({
        [`POST ${SIMULATIONS_URL}`]: {
          status: 404,
          body: errorBody('NOT_FOUND', 'Unable to retrieve specified IAM entity.'),
        },
      });
      renderApp(`${SIMULATOR_PATH}?identity=${encodeURIComponent(developer.arn)}`);
      await user.type(await screen.findByRole('textbox', { name: 'Actions' }), 'sqs:SendMessage');

      // Act
      await user.click(screen.getByRole('button', { name: 'Run simulation' }));

      // Assert
      expect(await screen.findByText('Failed to run the simulation')).toBeVisible();
      expect(screen.getByText('Unable to retrieve specified IAM entity.')).toBeVisible();
    });
  });

  describe('when simulating a custom policy', () => {
    it('should add the context keys the policy uses and send their values', async () => {
      // Arrange
      const user = userEvent.setup();
      const policy = JSON.stringify({
        Version: '2012-10-17',
        Statement: [
          {
            Effect: 'Allow',
            Action: 's3:GetObject',
            Resource: '*',
            Condition: { IpAddress: { 'aws:SourceIp': '10.0.0.0/8' } },
          },
        ],
      });
      const fetchMock = mockSimulatorApi({
        [`POST ${CONTEXT_KEYS_URL}`]: { body: { contextKeys: ['aws:SourceIp'] } },
        [`POST ${SIMULATIONS_URL}`]: { body: { results: [result({ action: 's3:GetObject' })] } },
      });
      renderApp(SIMULATOR_PATH);
      await user.click(await screen.findByRole('radio', { name: /Custom policy/ }));
      fireEvent.change(screen.getByLabelText('Identity-based policy'), {
        target: { value: policy },
      });
      await user.click(screen.getByRole('button', { name: 'Find context keys' }));
      expect(await screen.findByDisplayValue('aws:SourceIp')).toBeVisible();
      await user.type(screen.getByLabelText('Values of context key 1'), '10.1.2.3');
      await user.type(screen.getByRole('textbox', { name: 'Actions' }), 's3:GetObject');

      // Act
      await user.click(screen.getByRole('button', { name: 'Run simulation' }));

      // Assert
      expect(await screen.findByText('Allowed')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', CONTEXT_KEYS_URL)).toEqual([
        { source: { type: 'custom', policies: [policy] } },
      ]);
      expect(getRequestBodies(fetchMock, 'POST', SIMULATIONS_URL)).toEqual([
        {
          source: { type: 'custom', policies: [policy] },
          actions: ['s3:GetObject'],
          resources: [],
          contextEntries: [{ key: 'aws:SourceIp', type: 'string', values: ['10.1.2.3'] }],
        },
      ]);
    });
  });

  describe('when opened from an identity', () => {
    it('should open the simulator with the role chosen from its Permissions tab', async () => {
      // Arrange
      const user = userEvent.setup();
      const roleName = ordersRole.roleName;
      mockSimulatorApi({
        [iamApiUrls.role(roleName)]: { body: { role: createRoleDetail(roleName) } },
        [`${iamApiUrls.role(roleName)}/policies`]: { body: { policies: [] } },
      });
      renderApp(`/iam/roles/${roleName}`);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Simulate' }));

      // Assert
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Policy simulator' }),
      ).toBeVisible();
      expect(await screen.findByText(roleName)).toBeVisible();
    });
  });
});
