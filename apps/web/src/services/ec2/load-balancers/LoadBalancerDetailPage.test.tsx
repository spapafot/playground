import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import type { ListenerSummary, RuleSummary } from './load-balancer-types';
import {
  ALB_ARN,
  createClassicLoadBalancer,
  createInstanceOption,
  createLoadBalancer,
  createTargetGroup,
  INSTANCE_ID,
  loadBalancingUrls,
  networkLookups,
  TG_ARN,
} from './load-balancing-test-data';

const LISTENER_ID = 'be79804c';
const LISTENER: ListenerSummary = {
  listenerId: LISTENER_ID,
  arn: `${ALB_ARN.replace(':loadbalancer/', ':listener/')}/${LISTENER_ID}`,
  protocol: 'HTTP',
  port: 80,
  defaultActions: [
    {
      type: 'forward',
      targetGroups: [{ arn: TG_ARN, name: 'web-tg', weight: 1 }],
      redirect: null,
      fixedResponse: null,
    },
  ],
};
const RULES: RuleSummary[] = [
  {
    ruleId: 'c4c03042',
    arn: `${LISTENER.arn}/c4c03042`,
    priority: '10',
    isDefault: false,
    conditions: [{ field: 'path-pattern', values: ['/api/*'], headerName: null }],
    actions: LISTENER.defaultActions,
  },
  {
    ruleId: '96b4d072',
    arn: `${LISTENER.arn}/96b4d072`,
    priority: 'default',
    isDefault: true,
    conditions: [],
    actions: LISTENER.defaultActions,
  },
];

function mockApplicationApi() {
  return mockApi({
    ...networkLookups,
    [loadBalancingUrls.elbv2('web')]: { body: { loadBalancer: createLoadBalancer() } },
    [loadBalancingUrls.elbv2('web', '/listeners')]: { body: { listeners: [LISTENER] } },
    [loadBalancingUrls.elbv2('web', `/listeners/${LISTENER_ID}/rules`)]: {
      body: { rules: RULES },
    },
    [`POST ${loadBalancingUrls.elbv2('web', '/listeners')}`]: {
      status: 201,
      body: { listener: LISTENER },
    },
    [loadBalancingUrls.targetGroups]: { body: { targetGroups: [createTargetGroup()] } },
  });
}

describe('LoadBalancerDetailPage', () => {
  describe('for an Application Load Balancer', () => {
    it('should show the details and the listeners with their default action', async () => {
      // Arrange
      mockApplicationApi();

      // Act
      renderApp(ec2Paths.loadBalancer('web'));

      // Assert
      expect(await screen.findByRole('heading', { level: 1, name: 'web' })).toBeInTheDocument();
      expect(await screen.findByText('Application')).toBeInTheDocument();
      expect(screen.getByText('127.0.0.1:41139')).toBeInTheDocument();
      expect(await screen.findByText('HTTP:80')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'web-tg' })).toHaveAttribute(
        'href',
        ec2Paths.targetGroup('web-tg'),
      );
    });

    it('should list the rules of the selected listener with the default rule last', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApplicationApi();
      renderApp(ec2Paths.loadBalancer('web'));

      // Act
      await user.click(await screen.findByRole('radio', { name: 'Select HTTP:80' }));

      // Assert
      expect(await screen.findByText('Path pattern is /api/*')).toBeInTheDocument();
      expect(screen.getByText('If no other rule applies')).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: 'Select rule default' })).toBeInTheDocument();
    });

    it('should add a listener that forwards to the chosen target group', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApplicationApi();
      renderApp(ec2Paths.loadBalancer('web'));
      await user.click(await screen.findByRole('button', { name: 'Add listener' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Add listener' }));
      await user.type(dialog.getByLabelText('Port'), '8080');
      await user.click(dialog.getByRole('button', { name: /Select a target group/ }));
      await user.click(await screen.findByRole('option', { name: /web-tg/ }));

      // Act
      await user.click(dialog.getByRole('button', { name: 'Add' }));

      // Assert
      await waitFor(() =>
        expect(
          getRequestBodies(fetchMock, 'POST', loadBalancingUrls.elbv2('web', '/listeners')),
        ).toEqual([{ protocol: 'HTTP', port: 8080, targetGroupArn: TG_ARN }]),
      );
    });

    it('should show the not-found state for a missing load balancer', async () => {
      // Arrange
      mockApi({
        [loadBalancingUrls.elbv2('gone')]: {
          status: 404,
          body: errorBody('NOT_FOUND', "Load balancer 'gone' not found"),
        },
      });

      // Act
      renderApp(ec2Paths.loadBalancer('gone'));

      // Assert
      expect(await screen.findByText('Load balancer not found')).toBeInTheDocument();
    });
  });

  describe('for a Classic Load Balancer', () => {
    function mockClassicApi() {
      return mockApi({
        ...networkLookups,
        [loadBalancingUrls.classic('old')]: { body: { loadBalancer: createClassicLoadBalancer() } },
        [loadBalancingUrls.classic('old', '/instance-health')]: {
          body: {
            instances: [
              {
                instanceId: INSTANCE_ID,
                state: 'OutOfService',
                reasonCode: 'ELB',
                description: 'Instance registration is still in progress.',
              },
            ],
          },
        },
        [loadBalancingUrls.instances]: { body: { instances: [createInstanceOption()] } },
        [`POST ${loadBalancingUrls.classic('old', '/instances/deregister')}`]: { status: 204 },
      });
    }

    it('should show the Classic tabs with the listeners and the health check', async () => {
      // Arrange
      const user = userEvent.setup();
      mockClassicApi();
      renderApp(ec2Paths.loadBalancer('old', { classic: true }));
      expect(await screen.findByText('Classic')).toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('tab', { name: 'Health checks' }));

      // Assert
      expect(await screen.findByText('HTTP:80/index.html')).toBeInTheDocument();
      expect(screen.getByText('2 seconds')).toBeInTheDocument();
    });

    it('should deregister the selected target instances', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockClassicApi();
      renderApp(ec2Paths.loadBalancer('old', { classic: true }));
      await user.click(await screen.findByRole('tab', { name: 'Target instances' }));
      expect(await screen.findByText('OutOfService')).toBeInTheDocument();
      expect(screen.getByText('web-1')).toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('checkbox', { name: `Select ${INSTANCE_ID}` }));
      await user.click(screen.getByRole('button', { name: 'Deregister' }));

      // Assert
      await waitFor(() =>
        expect(
          getRequestBodies(
            fetchMock,
            'POST',
            loadBalancingUrls.classic('old', '/instances/deregister'),
          ),
        ).toEqual([{ instanceIds: [INSTANCE_ID] }]),
      );
    });
  });
});
