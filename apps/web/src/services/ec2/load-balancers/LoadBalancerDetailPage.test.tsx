import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  lateRoute,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import {
  CERTIFICATE_ARN,
  createClassicLoadBalancer,
  createDefaultRule,
  createInstanceOption,
  createListener,
  createLoadBalancer,
  createRule,
  createTargetGroup,
  INSTANCE_ID,
  LISTENER_ID,
  loadBalancingUrls,
  networkLookups,
  RULE_ID,
} from './load-balancing-test-data';

const LISTENER = createListener();
const RULES = [createRule(), createDefaultRule()];

function mockApplicationApi(extraRoutes: Parameters<typeof mockApi>[0] = {}) {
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
    ...extraRoutes,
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

    it('should link to the load balancer when its listener answers on this machine', async () => {
      // Arrange
      mockApplicationApi({
        [loadBalancingUrls.elbv2('web', '/url')]: { body: { url: 'http://127.0.0.1:41139' } },
      });

      // Act
      renderApp(ec2Paths.loadBalancer('web'));

      // Assert
      expect(
        await screen.findByRole('link', { name: /Open http:\/\/127\.0\.0\.1:41139/ }),
      ).toHaveAttribute('href', 'http://127.0.0.1:41139');
    });

    it('should show the DNS name without a link when nothing answers there', async () => {
      // Arrange
      const fetchMock = mockApplicationApi({
        [loadBalancingUrls.elbv2('web', '/url')]: { body: { url: null } },
      });

      // Act
      renderApp(ec2Paths.loadBalancer('web'));

      // Assert
      expect(await screen.findByText('127.0.0.1:41139')).toBeInTheDocument();
      await waitFor(() =>
        expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/url'))).toBe(true),
      );
      expect(screen.queryByRole('link', { name: /^Open / })).not.toBeInTheDocument();
    });

    it('should delete the selected listener', async () => {
      // Arrange
      const user = userEvent.setup();
      let isDeleted = false;
      mockApplicationApi({
        [loadBalancingUrls.elbv2('web', '/listeners')]: () => ({
          body: { listeners: isDeleted ? [] : [LISTENER] },
        }),
        // The table drops the row while the load balancer is still on its way
        [loadBalancingUrls.elbv2('web')]: lateRoute({
          body: { loadBalancer: createLoadBalancer() },
        }),
        [`DELETE ${loadBalancingUrls.elbv2('web', `/listeners/${LISTENER_ID}`)}`]: () => {
          isDeleted = true;
          return { status: 204 };
        },
      });
      renderApp(ec2Paths.loadBalancer('web'));
      await user.click(await screen.findByRole('radio', { name: 'Select HTTP:80' }));
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = within(screen.getByRole('dialog', { name: 'Delete listener' }));

      // Act
      await user.click(dialog.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('Successfully deleted listener HTTP:80.')).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('should delete the selected rule', async () => {
      // Arrange
      const user = userEvent.setup();
      let isDeleted = false;
      const rulesPath = `/listeners/${LISTENER_ID}/rules`;
      mockApplicationApi({
        [loadBalancingUrls.elbv2('web', rulesPath)]: () => ({
          body: { rules: isDeleted ? RULES.slice(1) : RULES },
        }),
        // The table drops the row while the load balancer is still on its way
        [loadBalancingUrls.elbv2('web')]: lateRoute({
          body: { loadBalancer: createLoadBalancer() },
        }),
        [`DELETE ${loadBalancingUrls.elbv2('web', `${rulesPath}/${RULE_ID}`)}`]: () => {
          isDeleted = true;
          return { status: 204 };
        },
      });
      renderApp(ec2Paths.loadBalancer('web'));
      await user.click(await screen.findByRole('radio', { name: 'Select HTTP:80' }));
      await user.click(await screen.findByRole('radio', { name: 'Select rule 10' }));
      await user.click(screen.getByRole('button', { name: 'Delete rule' }));
      const dialog = within(screen.getByRole('dialog', { name: 'Delete rule' }));

      // Act
      await user.click(dialog.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('Successfully deleted the rule.')).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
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

    it('should delete the selected listener', async () => {
      // Arrange
      const user = userEvent.setup();
      let isDeleted = false;
      const listener = (port: number) => ({
        protocol: 'HTTP',
        port,
        instanceProtocol: 'HTTP',
        instancePort: 80,
        certificateArn: null,
      });
      mockApi({
        ...networkLookups,
        [loadBalancingUrls.classic('old')]: () => ({
          body: {
            loadBalancer: createClassicLoadBalancer({
              listeners: isDeleted ? [listener(80)] : [listener(80), listener(8080)],
            }),
          },
        }),
        [`DELETE ${loadBalancingUrls.classic('old', '/listeners/8080')}`]: () => {
          isDeleted = true;
          return { status: 204 };
        },
      });
      renderApp(ec2Paths.loadBalancer('old', { classic: true }));
      const row = (await screen.findByRole('cell', { name: '8080' })).closest('tr') as HTMLElement;
      await user.click(within(row).getByRole('radio'));
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = within(screen.getByRole('dialog', { name: 'Delete listener' }));

      // Act
      await user.click(dialog.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText(/^Successfully deleted listener .*8080/)).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('should give an HTTPS listener another certificate', async () => {
      // Arrange
      const user = userEvent.setup();
      const certificateUrl = loadBalancingUrls.classic('old', '/listeners/443/certificate');
      const otherArn = `${CERTIFICATE_ARN}-other`;
      const fetchMock = mockApi({
        ...networkLookups,
        [loadBalancingUrls.classic('old')]: {
          body: {
            loadBalancer: createClassicLoadBalancer({
              listeners: [80, 443].map((port) => ({
                protocol: port === 443 ? 'HTTPS' : 'HTTP',
                port,
                instanceProtocol: 'HTTP',
                instancePort: 80,
                certificateArn: port === 443 ? CERTIFICATE_ARN : null,
              })),
            }),
          },
        },
        '/api/apigateway/domain-names/certificates': {
          body: {
            certificates: [
              { arn: CERTIFICATE_ARN, domainName: 'one.example.com', status: 'ISSUED' },
              { arn: otherArn, domainName: 'two.example.com', status: 'ISSUED' },
            ],
          },
        },
        [`PUT ${certificateUrl}`]: { status: 204 },
      });
      renderApp(ec2Paths.loadBalancer('old', { classic: true }));
      await user.click(await screen.findByRole('radio', { name: 'Select HTTP:80' }));
      expect(screen.getByRole('button', { name: 'Change certificate' })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
      await user.click(screen.getByRole('radio', { name: 'Select HTTPS:443' }));
      await user.click(screen.getByRole('button', { name: 'Change certificate' }));
      const dialog = within(screen.getByRole('dialog', { name: 'Change certificate' }));
      const choose = async (name: string) => {
        await user.click(dialog.getByRole('button', { name: /Certificate \(from ACM\)/ }));
        await user.click(await screen.findByRole('option', { name: new RegExp(name) }));
        await user.click(dialog.getByRole('button', { name: 'Save changes' }));
      };

      // Act
      await choose('one.example.com');
      expect(
        dialog.getByText('The listener has this certificate already. Choose another one.'),
      ).toBeInTheDocument();
      await choose('two.example.com');

      // Assert
      expect(
        await screen.findByText('Successfully changed the certificate of listener HTTPS:443.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', certificateUrl)).toEqual([
        { certificateArn: otherArn },
      ]);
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
      expect(await screen.findByText('Successfully deregistered 1 instance.')).toBeInTheDocument();
    });
  });
});
