import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, expectErrorInDialog, mockApi, renderApp } from '../../../test/test-utils';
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
import type { WebAclSummary } from './load-balancer-types';

const { classic, elbv2, targetGroup } = loadBalancingUrls;
const MESSAGE = 'The resource changed meanwhile.';
const REFUSED = { status: 400, body: errorBody('ValidationError', MESSAGE) };
const LISTENER_URL = elbv2('web', `/listeners/${LISTENER_ID}`);
const OTHER_CERTIFICATE_ARN = `${CERTIFICATE_ARN}-other`;
const WEB_ACL: WebAclSummary = {
  name: 'shield',
  arn: 'arn:aws:wafv2:us-east-1:000000000000:regional/webacl/shield/1111',
  description: null,
};
const PAGES = {
  application: ec2Paths.loadBalancer('web', { listenerId: LISTENER_ID }),
  classic: ec2Paths.loadBalancer('old', { classic: true }),
  targetGroup: ec2Paths.targetGroup('web-tg'),
};

async function chooseCertificate(
  user: UserEvent,
  dialog: ReturnType<typeof within>,
): Promise<void> {
  await user.click(await dialog.findByRole('button', { name: /Certificate \(from ACM\)/ }));
  await user.click(await screen.findByRole('option', { name: /app\.example\.com/ }));
}

function classicListener(port: number) {
  return {
    protocol: 'HTTP',
    port,
    instanceProtocol: 'HTTP',
    instancePort: 80,
    certificateArn: null,
  };
}

function mockLoadBalancing(extraRoutes: Parameters<typeof mockApi>[0]) {
  return mockApi({
    ...networkLookups,
    [elbv2('web')]: { body: { loadBalancer: createLoadBalancer() } },
    [elbv2('web', '/url')]: { body: { url: null } },
    [elbv2('web', '/listeners')]: {
      body: {
        listeners: [createListener({ protocol: 'HTTPS', certificateArn: CERTIFICATE_ARN })],
      },
    },
    [`${LISTENER_URL}/rules`]: { body: { rules: [createRule(), createDefaultRule()] } },
    [`${LISTENER_URL}/certificates`]: {
      body: {
        certificates: [
          { certificateArn: CERTIFICATE_ARN, isDefault: true },
          { certificateArn: OTHER_CERTIFICATE_ARN, isDefault: false },
        ],
      },
    },
    [elbv2('web', '/attributes')]: {
      body: { attributes: [{ key: 'idle_timeout.timeout_seconds', value: '60' }] },
    },
    [elbv2('web', '/tags')]: { body: { tags: [] } },
    [elbv2('web', '/web-acl')]: { body: { webAcl: WEB_ACL } },
    [`${loadBalancingUrls.loadBalancers}/web-acls`]: { body: { webAcls: [WEB_ACL] } },
    '/api/apigateway/domain-names/certificates': {
      body: {
        certificates: [
          { arn: `${CERTIFICATE_ARN}-new`, domainName: 'app.example.com', status: 'ISSUED' },
        ],
      },
    },
    [classic('old')]: {
      body: {
        loadBalancer: createClassicLoadBalancer({
          listeners: [
            classicListener(80),
            classicListener(8080),
            { ...classicListener(443), protocol: 'HTTPS', certificateArn: CERTIFICATE_ARN },
          ],
          instanceIds: [],
        }),
      },
    },
    [classic('old', '/attributes')]: {
      body: {
        attributes: {
          crossZoneLoadBalancing: true,
          connectionDraining: { enabled: true, timeout: 300 },
          idleTimeout: 60,
        },
      },
    },
    [classic('old', '/instance-health')]: { body: { instances: [] } },
    [loadBalancingUrls.instances]: { body: { instances: [createInstanceOption()] } },
    [loadBalancingUrls.targetGroups]: { body: { targetGroups: [createTargetGroup()] } },
    [targetGroup('web-tg')]: { body: { targetGroup: createTargetGroup() } },
    [targetGroup('web-tg', '/targets')]: { body: { targets: [] } },
    [targetGroup('web-tg', '/attributes')]: { body: { attributes: [] } },
    [targetGroup('web-tg', '/tags')]: { body: { tags: [] } },
    ...extraRoutes,
  });
}

function choose(user: UserEvent, actionsLabel: string, name: string) {
  return async () => {
    await user.click(await screen.findByRole('button', { name: actionsLabel }));
    await user.click(await screen.findByRole('menuitem', { name }));
  };
}

function press(user: UserEvent, role: string, name: string | RegExp) {
  return async () => user.click(await screen.findByRole(role, { name }));
}

interface RefusedChange {
  page: keyof typeof PAGES;
  dialogName: string;
  /** Of the button that sends the change; "Save changes" when left out. */
  button?: string;
  route: string;
  header: string;
  /** Opens the dialog. */
  open: (user: UserEvent) => Array<() => Promise<void>>;
  /** What the form needs before it sends anything. */
  fill?: (user: UserEvent, dialog: ReturnType<typeof within>) => Promise<void>;
}

const REFUSED_CHANGES: RefusedChange[] = [
  {
    page: 'application',
    dialogName: 'Edit security groups',
    route: `PATCH ${elbv2('web', '/security-groups')}`,
    header: 'Failed to update security groups',
    open: (user) => [choose(user, 'Actions', 'Edit security groups')],
  },
  {
    page: 'application',
    dialogName: 'Edit subnets',
    route: `PATCH ${elbv2('web', '/subnets')}`,
    header: 'Failed to update subnets',
    open: (user) => [choose(user, 'Actions', 'Edit subnets')],
  },
  {
    page: 'application',
    dialogName: 'Edit IP address type',
    route: `PUT ${elbv2('web', '/ip-address-type')}`,
    header: 'Failed to update IP address type',
    open: (user) => [choose(user, 'Actions', 'Edit IP address type')],
  },
  {
    page: 'application',
    dialogName: 'Edit load balancer attributes',
    route: `PUT ${elbv2('web', '/attributes')}`,
    header: 'Failed to update the attributes',
    open: (user) => [choose(user, 'Actions', 'Edit load balancer attributes')],
    fill: async (user, dialog) => user.click((await dialog.findAllByRole('checkbox'))[0]!),
  },
  {
    page: 'application',
    dialogName: 'Manage tags',
    button: 'Save',
    route: `PUT ${elbv2('web', '/tags')}`,
    header: 'Failed to save tags',
    open: (user) => [choose(user, 'Actions', 'Manage tags')],
  },
  {
    page: 'application',
    dialogName: 'Change web ACL',
    route: `PUT ${elbv2('web', '/web-acl')}`,
    header: 'Failed to associate the web ACL',
    open: (user) => [press(user, 'tab', 'Integrations'), press(user, 'button', 'Change web ACL')],
  },
  {
    page: 'application',
    dialogName: 'Disassociate web ACL',
    button: 'Disassociate web ACL',
    route: `PUT ${elbv2('web', '/web-acl')}`,
    header: 'Failed to disassociate the web ACL',
    open: (user) => [
      press(user, 'tab', 'Integrations'),
      press(user, 'button', 'Disassociate web ACL'),
    ],
  },
  {
    page: 'application',
    dialogName: 'Delete listener',
    button: 'Delete',
    route: `DELETE ${LISTENER_URL}`,
    header: 'Failed to delete the listener',
    open: (user) => [press(user, 'button', 'Delete')],
  },
  {
    page: 'application',
    dialogName: 'Delete rule',
    button: 'Delete',
    route: `DELETE ${LISTENER_URL}/rules/${RULE_ID}`,
    header: 'Failed to delete the rule',
    open: (user) => [press(user, 'radio', 'Select rule 10'), press(user, 'button', 'Delete rule')],
  },
  {
    page: 'application',
    dialogName: 'Add certificate',
    button: 'Add certificate',
    route: `POST ${LISTENER_URL}/certificates`,
    header: 'Failed to add the certificate',
    open: (user) => [press(user, 'button', 'Add certificate')],
    fill: chooseCertificate,
  },
  {
    page: 'application',
    dialogName: 'Remove certificates',
    button: 'Remove',
    route: `POST ${LISTENER_URL}/certificates/remove`,
    header: 'Failed to remove the certificates',
    open: (user) => [
      press(user, 'checkbox', `Select certificate ${OTHER_CERTIFICATE_ARN}`),
      press(user, 'button', 'Remove'),
    ],
  },
  {
    page: 'classic',
    dialogName: 'Edit load balancer attributes',
    route: `PATCH ${classic('old', '/attributes')}`,
    header: 'Failed to update load balancer attributes',
    open: (user) => [choose(user, 'Actions', 'Edit load balancer attributes')],
  },
  {
    page: 'classic',
    dialogName: 'Edit health check settings',
    route: `PATCH ${classic('old', '/health-check')}`,
    header: 'Failed to update the health check settings',
    open: (user) => [press(user, 'tab', 'Health checks'), press(user, 'button', 'Edit')],
  },
  {
    page: 'classic',
    dialogName: 'Add listener',
    button: 'Add',
    route: `POST ${classic('old', '/listeners')}`,
    header: 'Failed to add the listener',
    open: (user) => [press(user, 'button', 'Add listener')],
    fill: async (_user, dialog) => {
      fireEvent.change(dialog.getByLabelText('Listener port'), { target: { value: '9090' } });
    },
  },
  {
    page: 'classic',
    dialogName: 'Change certificate',
    route: `PUT ${classic('old', '/listeners/443/certificate')}`,
    header: 'Failed to change the certificate',
    open: (user) => [
      press(user, 'radio', 'Select HTTPS:443'),
      press(user, 'button', 'Change certificate'),
    ],
    fill: chooseCertificate,
  },
  {
    page: 'classic',
    dialogName: 'Delete listener',
    button: 'Delete',
    route: `DELETE ${classic('old', '/listeners/80')}`,
    header: 'Failed to delete the listener',
    open: (user) => [press(user, 'radio', 'Select HTTP:80'), press(user, 'button', 'Delete')],
  },
  {
    page: 'classic',
    dialogName: 'Manage instances',
    button: 'Register',
    route: `POST ${classic('old', '/instances')}`,
    header: 'Failed to register instances',
    open: (user) => [
      press(user, 'tab', 'Target instances'),
      press(user, 'button', 'Manage instances'),
    ],
    fill: async (user, dialog) =>
      user.click(await dialog.findByRole('checkbox', { name: `Select ${INSTANCE_ID}` })),
  },
  {
    page: 'targetGroup',
    dialogName: 'Register targets',
    button: 'Register pending targets',
    route: `POST ${targetGroup('web-tg', '/targets')}`,
    header: 'Failed to register targets',
    open: (user) => [press(user, 'button', 'Register targets')],
    fill: async (user, dialog) =>
      user.click(await dialog.findByRole('checkbox', { name: `Select ${INSTANCE_ID}` })),
  },
  {
    page: 'targetGroup',
    dialogName: 'Edit health check settings',
    route: `PATCH ${targetGroup('web-tg', '/health-check')}`,
    header: 'Failed to update the health check settings',
    open: (user) => [press(user, 'tab', 'Health checks'), press(user, 'button', 'Edit')],
  },
  {
    page: 'targetGroup',
    dialogName: 'Delete target group',
    button: 'Delete',
    route: `DELETE ${targetGroup('web-tg')}`,
    header: 'Failed to delete target group',
    open: (user) => [choose(user, 'Actions', 'Delete')],
  },
];

describe('A change that the API refuses', () => {
  it.each(REFUSED_CHANGES)(
    'should show its error in "$dialogName" ($page)',
    async ({ page, dialogName, button = 'Save changes', route, header, open, fill }) => {
      // Arrange
      const user = userEvent.setup();
      mockLoadBalancing({ [route]: REFUSED });
      renderApp(PAGES[page]);
      for (const step of open(user)) await step();
      const dialog = within(await screen.findByRole('dialog', { name: dialogName }));
      await waitFor(() => expect(dialog.queryByText(/^Loading/)).not.toBeInTheDocument());
      await fill?.(user, dialog);

      // Act
      await user.click(dialog.getByRole('button', { name: button }));

      // Assert
      await expectErrorInDialog(dialogName, { header, message: MESSAGE });
    },
  );

  it.each([
    {
      page: 'application',
      action: 'Edit load balancer attributes',
      url: elbv2('web', '/attributes'),
    },
    { page: 'application', action: 'Manage tags', url: elbv2('web', '/tags') },
    {
      page: 'classic',
      action: 'Edit load balancer attributes',
      url: classic('old', '/attributes'),
    },
    { page: 'targetGroup', action: 'Manage tags', url: targetGroup('web-tg', '/tags') },
  ] as const)(
    'should say in "$action" ($page) that nothing was loaded',
    async ({ page, action, url }) => {
      // Arrange
      const user = userEvent.setup();
      mockLoadBalancing({ [url]: REFUSED });
      renderApp(PAGES[page]);

      // Act
      await choose(user, 'Actions', action)();

      // Assert
      const dialog = within(screen.getByRole('dialog', { name: action }));
      expect(await dialog.findByText(MESSAGE)).toBeInTheDocument();
      expect(dialog.queryByText(/^Loading/)).not.toBeInTheDocument();
      expect(dialog.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    },
  );

  it('should not show an old error when the dialog opens again', async () => {
    // Arrange
    const user = userEvent.setup();
    mockLoadBalancing({ [`DELETE ${LISTENER_URL}`]: REFUSED });
    renderApp(PAGES.application);
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Delete listener' }));
    await user.click(dialog.getByRole('button', { name: 'Delete' }));
    await dialog.findByRole('alert');
    await user.click(dialog.getByRole('button', { name: 'Cancel' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(screen.getByRole('dialog', { name: 'Delete listener' })).toBeInTheDocument();
    expect(screen.queryByText(MESSAGE)).not.toBeInTheDocument();
  });

  it('should keep the certificate dialog and its error when the listener is gone', async () => {
    // Arrange
    const user = userEvent.setup();
    const secure = { ...classicListener(443), protocol: 'HTTPS', certificateArn: CERTIFICATE_ARN };
    let listeners = [classicListener(80), secure];
    mockLoadBalancing({
      [classic('old')]: () => ({
        body: { loadBalancer: createClassicLoadBalancer({ listeners, instanceIds: [] }) },
      }),
      [`PUT ${classic('old', '/listeners/443/certificate')}`]: {
        status: 404,
        body: errorBody('ListenerNotFound', MESSAGE),
      },
    });
    renderApp(PAGES.classic);
    await press(user, 'radio', 'Select HTTPS:443')();
    await press(user, 'button', 'Change certificate')();
    const dialog = within(screen.getByRole('dialog', { name: 'Change certificate' }));
    await chooseCertificate(user, dialog);
    listeners = [classicListener(80)];

    // Act
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert: another listener does not open the dialog by itself later
    await waitFor(() =>
      expect(screen.queryByRole('radio', { name: 'Select HTTPS:443' })).not.toBeInTheDocument(),
    );
    expect(await dialog.findByText(MESSAGE)).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('should close the typed confirmation of a load balancer and report the error', async () => {
    // Arrange
    const user = userEvent.setup();
    mockLoadBalancing({ [`DELETE ${elbv2('web')}`]: REFUSED });
    renderApp(PAGES.application);
    await choose(user, 'Actions', 'Delete load balancer')();
    const dialog = within(screen.getByRole('dialog', { name: 'Delete load balancer' }));
    await user.type(dialog.getByRole('textbox'), 'confirm');

    // Act
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Failed to delete load balancer')).toBeVisible();
    expect(screen.getByText(MESSAGE)).toBeVisible();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
