import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import { listenerPaths } from './listener-paths';
import {
  CERTIFICATE_ARN,
  createClassicLoadBalancer,
  createDefaultRule,
  createListener,
  createLoadBalancer,
  createRule,
  createTargetGroup,
  LISTENER_ID,
  loadBalancingUrls,
  networkLookups,
  RULE_ID,
  TG_ARN,
} from './load-balancing-test-data';

const LISTENERS_URL = loadBalancingUrls.elbv2('web', '/listeners');
const LISTENER_URL = `${LISTENERS_URL}/${LISTENER_ID}`;
const SECOND_TG_ARN = `${TG_ARN}-2`;
const SSL_POLICY = 'ELBSecurityPolicy-TLS13-1-2-2021-06';
const HTTPS_LISTENER = createListener({
  protocol: 'HTTPS',
  port: 443,
  sslPolicy: SSL_POLICY,
  certificateArn: CERTIFICATE_ARN,
});
const PEM = (label: string) => `-----BEGIN ${label}-----\nMIIB\n-----END ${label}-----`;

type User = ReturnType<typeof userEvent.setup>;

const PORT_TAKEN_MESSAGE =
  'The load balancer already has a listener on port 8080. Enter another port.';
const PORT_TAKEN = {
  status: 409,
  body: errorBody('DuplicateListenerException', PORT_TAKEN_MESSAGE),
};

function mockListenerApi(extraRoutes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    ...networkLookups,
    [loadBalancingUrls.elbv2('web')]: { body: { loadBalancer: createLoadBalancer() } },
    [LISTENERS_URL]: { body: { listeners: [createListener()] } },
    [`${LISTENER_URL}/rules`]: { body: { rules: [createRule(), createDefaultRule()] } },
    [`POST ${LISTENERS_URL}`]: { status: 201, body: { listener: createListener() } },
    [`PATCH ${LISTENER_URL}`]: { body: { listener: createListener() } },
    [`POST ${LISTENER_URL}/rules`]: { status: 201, body: { rule: createRule() } },
    [`PATCH ${LISTENER_URL}/rules/${RULE_ID}`]: { status: 204 },
    [`PUT ${LISTENER_URL}/rule-priorities`]: { status: 204 },
    [loadBalancingUrls.targetGroups]: {
      body: {
        targetGroups: [
          createTargetGroup(),
          createTargetGroup({ name: 'canary-tg', arn: SECOND_TG_ARN }),
        ],
      },
    },
    '/api/ec2/load-balancers/ssl-policies?type=application': {
      body: { sslPolicies: [{ name: SSL_POLICY, protocols: ['TLSv1.2', 'TLSv1.3'] }] },
    },
    [loadBalancingUrls.trustStores]: { body: { trustStores: [] } },
    '/api/apigateway/domain-names/certificates': {
      body: {
        certificates: [{ arn: CERTIFICATE_ARN, domainName: 'app.example.com', status: 'ISSUED' }],
      },
    },
    ...extraRoutes,
  });
}

async function chooseTargetGroup(user: User, name: string) {
  await user.click(await screen.findByRole('button', { name: /Select a target group/ }));
  await user.click(await screen.findByRole('option', { name: new RegExp(name) }));
}

function setValue(label: string | RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function changeTo(field: HTMLElement, value: string) {
  fireEvent.change(field, { target: { value } });
}

async function chooseHttps(user: User) {
  await user.click(await screen.findByRole('button', { name: /Protocol HTTP/ }));
  await user.click(await screen.findByRole('option', { name: 'HTTPS' }));
}

describe('Add listener', () => {
  it('should share the traffic between two target groups by weight', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockListenerApi();
    renderApp(listenerPaths.addListener('web'));
    await user.type(await screen.findByLabelText('Port'), '8080');
    await chooseTargetGroup(user, 'web-tg');
    await user.click(screen.getByRole('button', { name: 'Add target group' }));
    await chooseTargetGroup(user, 'canary-tg');
    setValue('Weight', '3');
    await user.click(screen.getByRole('checkbox', { name: /Turn on target group stickiness/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Add listener' }));

    // Assert
    expect(await screen.findByText('Successfully added the listener.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', LISTENERS_URL)).toEqual([
      {
        protocol: 'HTTP',
        port: 8080,
        action: {
          type: 'forward',
          targetGroups: [
            { arn: TG_ARN, weight: 3 },
            { arn: SECOND_TG_ARN, weight: 1 },
          ],
          stickinessSeconds: 3600,
        },
      },
    ]);
  });

  it('should send an HTTPS listener with an ACM certificate and a fixed response', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockListenerApi();
    renderApp(listenerPaths.addListener('web'));
    await chooseHttps(user);
    setValue('Port', '443');
    await user.click(screen.getByRole('radio', { name: 'Return fixed response' }));
    setValue('Response code', '404');
    await user.click(await screen.findByRole('button', { name: /Certificate \(from ACM\)/ }));
    await user.click(await screen.findByRole('option', { name: /app\.example\.com/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Add listener' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', LISTENERS_URL)).toEqual([
        {
          protocol: 'HTTPS',
          port: 443,
          action: { type: 'fixed-response', statusCode: '404', contentType: 'text/plain' },
          sslPolicy: SSL_POLICY,
          certificateArn: CERTIFICATE_ARN,
          mutualAuthentication: { mode: 'off' },
        },
      ]),
    );
  });

  it('should import a certificate with the listener, after checking its shape', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockListenerApi();
    renderApp(listenerPaths.addListener('web'));
    await chooseHttps(user);
    setValue('Port', '443');
    await chooseTargetGroup(user, 'web-tg');
    await user.click(screen.getByRole('button', { name: 'Import certificate' }));
    setValue('Certificate private key', PEM('PRIVATE KEY'));
    setValue('Certificate body', '-----BEGIN CERTIFICATE-----\nMIIB');
    await user.click(screen.getByRole('button', { name: 'Add listener' }));
    expect(await screen.findByText(/^Enter one PEM-encoded X\.509 certificate/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', LISTENERS_URL)).toEqual([]);
    setValue('Certificate body', PEM('CERTIFICATE'));

    // Act
    await user.click(screen.getByRole('button', { name: 'Add listener' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', LISTENERS_URL)).toMatchObject([
        {
          importedCertificate: {
            privateKey: PEM('PRIVATE KEY'),
            certificateBody: PEM('CERTIFICATE'),
          },
        },
      ]),
    );
  });

  it('should show what the API found in a certificate at its field until it changes', async () => {
    // Arrange
    const user = userEvent.setup();
    mockListenerApi({
      [`POST ${LISTENERS_URL}`]: {
        status: 400,
        body: errorBody(
          'VALIDATION_ERROR',
          'importedCertificate.privateKey: The private key does not belong to the certificate.',
        ),
      },
    });
    renderApp(listenerPaths.addListener('web'));
    await chooseHttps(user);
    setValue('Port', '443');
    await chooseTargetGroup(user, 'web-tg');
    await user.click(screen.getByRole('button', { name: 'Import certificate' }));
    setValue('Certificate private key', PEM('PRIVATE KEY'));
    setValue('Certificate body', PEM('CERTIFICATE'));

    // Act
    await user.click(screen.getByRole('button', { name: 'Add listener' }));

    // Assert
    const message = 'The private key does not belong to the certificate.';
    expect(await screen.findByText(message)).toBeVisible();
    expect(screen.getByLabelText('Certificate private key')).toHaveAccessibleDescription(
      expect.stringContaining(message),
    );
    await waitFor(() => expect(screen.getByLabelText('Certificate private key')).toHaveFocus());
    expect(screen.queryByText('Failed to add the listener')).not.toBeInTheDocument();
    setValue('Certificate private key', PEM('RSA PRIVATE KEY'));
    expect(screen.queryByText(message)).not.toBeInTheDocument();
  });

  it('should say at the port field that a listener has got the port meanwhile', async () => {
    // Arrange
    const user = userEvent.setup();
    let listeners = [createListener()];
    mockListenerApi({
      [LISTENERS_URL]: () => ({ body: { listeners } }),
      [`POST ${LISTENERS_URL}`]: () => {
        listeners = [...listeners, createListener({ listenerId: 'other', port: 8080 })];
        return PORT_TAKEN;
      },
    });
    renderApp(listenerPaths.addListener('web'));
    const port = await screen.findByLabelText('Port');
    changeTo(port, '8080');
    await chooseTargetGroup(user, 'web-tg');

    // Act
    await user.click(screen.getByRole('button', { name: 'Add listener' }));

    // Assert
    await waitFor(() => expect(port).toHaveFocus());
    expect(port).toHaveAccessibleDescription(expect.stringContaining(PORT_TAKEN_MESSAGE));
    expect(screen.queryByText('Failed to add the listener')).not.toBeInTheDocument();
    expect(screen.queryByText('Successfully added the listener.')).not.toBeInTheDocument();
    changeTo(port, '8081');
    expect(port).toBeValid();
  });

  it('should show the not-found state for a missing load balancer', async () => {
    // Arrange
    mockApi({});

    // Act
    renderApp(listenerPaths.addListener('gone'));

    // Assert
    expect(await screen.findByText('Load balancer not found')).toBeInTheDocument();
  });
});

describe('Edit listener', () => {
  it('should send only the changed action of a listener', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockListenerApi({
      [LISTENERS_URL]: { body: { listeners: [HTTPS_LISTENER] } },
      [`PATCH ${LISTENER_URL}`]: { body: { listener: HTTPS_LISTENER } },
    });
    renderApp(listenerPaths.editListener('web', LISTENER_ID));
    await screen.findByRole('heading', { level: 1, name: 'Edit listener HTTPS:443' });
    await user.click(screen.getByRole('radio', { name: 'Redirect to URL' }));
    setValue('Host', 'new.example.com');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully saved listener HTTPS:443.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', LISTENER_URL)).toEqual([
      {
        action: {
          type: 'redirect',
          protocol: 'HTTPS',
          host: 'new.example.com',
          port: '443',
          path: '/#{path}',
          query: '#{query}',
          statusCode: 'HTTP_301',
        },
      },
    ]);
  });

  it('should name the new port after it was changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockListenerApi({
      [LISTENERS_URL]: { body: { listeners: [HTTPS_LISTENER] } },
      [`PATCH ${LISTENER_URL}`]: { body: { listener: { ...HTTPS_LISTENER, port: 444 } } },
    });
    renderApp(listenerPaths.editListener('web', LISTENER_ID));
    changeTo(await screen.findByLabelText('Port'), '444');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully saved listener HTTPS:444.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', LISTENER_URL)).toEqual([{ port: 444 }]);
  });

  it('should name the port that the listener got elsewhere before the save', async () => {
    // Arrange
    const user = userEvent.setup();
    const movedElsewhere = { ...HTTPS_LISTENER, port: 446 };
    mockListenerApi({
      [LISTENERS_URL]: { body: { listeners: [HTTPS_LISTENER] } },
      [`PATCH ${LISTENER_URL}`]: { body: { listener: movedElsewhere } },
    });
    renderApp(listenerPaths.editListener('web', LISTENER_ID));
    await screen.findByLabelText('Port');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully saved listener HTTPS:446.')).toBeInTheDocument();
  });

  it('should not name the listener of a Gateway Load Balancer, which has no port', async () => {
    // Arrange
    const user = userEvent.setup();
    const ipListener = createListener({ protocol: null, port: null });
    mockListenerApi({
      [loadBalancingUrls.elbv2('web')]: {
        body: { loadBalancer: createLoadBalancer({ type: 'gateway' }) },
      },
      [LISTENERS_URL]: { body: { listeners: [ipListener] } },
      [`PATCH ${LISTENER_URL}`]: { body: { listener: ipListener } },
    });
    renderApp(listenerPaths.editListener('web', LISTENER_ID));
    expect(await screen.findByRole('heading', { name: 'Edit listener' })).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully saved listener.')).toBeInTheDocument();
  });

  it('should say at the port field that another listener has got the port meanwhile', async () => {
    // Arrange
    const user = userEvent.setup();
    mockListenerApi({ [`PATCH ${LISTENER_URL}`]: PORT_TAKEN });
    renderApp(listenerPaths.editListener('web', LISTENER_ID));
    const port = await screen.findByLabelText('Port');
    changeTo(port, '8080');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await waitFor(() => expect(port).toHaveFocus());
    expect(port).toHaveAccessibleDescription(expect.stringContaining(PORT_TAKEN_MESSAGE));
  });

  it('should not offer to edit a listener that signs users in', async () => {
    // Arrange
    const [forward] = createListener().defaultActions;
    const signIn = { ...forward!, type: 'authenticate-oidc', targetGroups: [] };
    mockListenerApi({
      [LISTENERS_URL]: {
        body: { listeners: [createListener({ defaultActions: [signIn, forward!] })] },
      },
    });

    // Act
    renderApp(listenerPaths.editListener('web', LISTENER_ID));

    // Assert
    expect(await screen.findByText("This listener can't be edited here")).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Edit listener HTTP:80' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to web' })).toHaveAttribute(
      'href',
      ec2Paths.loadBalancer('web', { listenerId: LISTENER_ID }),
    );
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
  });
});

describe('Listener rules', () => {
  it('should show a sign-in action of a rule by name and not offer to edit the rule', async () => {
    // Arrange
    const [forward] = createListener().defaultActions;
    const signIn = { ...forward!, type: 'authenticate-cognito', targetGroups: [] };
    const rule = createRule({ actions: [signIn, forward!] });
    mockListenerApi({
      [`${LISTENER_URL}/rules`]: { body: { rules: [rule, createDefaultRule()] } },
    });
    const user = userEvent.setup();
    renderApp(ec2Paths.loadBalancer('web', { listenerId: LISTENER_ID }));
    const row = (await screen.findByRole('radio', { name: 'Select rule 10' })).closest('tr')!;
    expect(row).toHaveTextContent(
      'Authenticate users: Amazon CognitoForward to target group: web-tg',
    );

    // Act
    await user.click(within(row).getByRole('radio'));
    await user.click(screen.getByRole('button', { name: 'Edit rule' }));

    // Assert
    expect(await screen.findByText("This rule can't be edited here")).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Edit rule' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to web' })).toHaveAttribute(
      'href',
      ec2Paths.loadBalancer('web', { listenerId: LISTENER_ID }),
    );
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
  });

  it('should add a rule with a name, a header condition and a query string condition', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockListenerApi();
    renderApp(listenerPaths.addRule('web', LISTENER_ID));
    changeTo(await screen.findByLabelText(/^Name/), 'canary');
    setValue('Priority', '20');
    await user.click(screen.getByRole('button', { name: 'Remove condition 1, Path' }));
    await user.click(screen.getByRole('button', { name: 'Add condition' }));
    await user.click(await screen.findByRole('menuitem', { name: 'HTTP header' }));
    setValue('HTTP header name', 'User-Agent');
    setValue('HTTP header value 1', '*Chrome*');
    await user.click(screen.getByRole('button', { name: 'Add condition' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Query string' }));
    setValue('Query string key 1', 'version');
    setValue('Query string value 1', '2');
    await chooseTargetGroup(user, 'canary-tg');

    // Act
    await user.click(screen.getByRole('button', { name: 'Add rule' }));

    // Assert
    expect(await screen.findByText('Successfully added the rule.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${LISTENER_URL}/rules`)).toEqual([
      {
        name: 'canary',
        priority: 20,
        conditions: [
          { field: 'http-header', headerName: 'User-Agent', values: ['*Chrome*'] },
          { field: 'query-string', queryStrings: [{ key: 'version', value: '2' }] },
        ],
        action: { type: 'forward', targetGroups: [{ arn: SECOND_TG_ARN }] },
      },
    ]);
  });

  it('should refuse a priority that another rule has', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockListenerApi();
    renderApp(listenerPaths.addRule('web', LISTENER_ID));
    changeTo(await screen.findByLabelText('Priority'), '10');

    // Act
    await user.click(screen.getByRole('button', { name: 'Add rule' }));

    // Assert
    expect(await screen.findByText('This priority is in use.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${LISTENER_URL}/rules`)).toEqual([]);
  });

  it('should save a changed condition of a rule', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockListenerApi();
    renderApp(listenerPaths.editRule('web', LISTENER_ID, RULE_ID));
    changeTo(await screen.findByLabelText('Path value 1'), '/v2/*');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully saved the rule.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', `${LISTENER_URL}/rules/${RULE_ID}`)).toEqual([
      { conditions: [{ field: 'path-pattern', values: ['/v2/*'] }] },
    ]);
  });

  it('should show what a rule rewrites, in the table and on the edit page', async () => {
    // Arrange
    const user = userEvent.setup();
    const rule = createRule({
      transforms: [{ type: 'url-rewrite', regex: '^/old', replace: '/new' }],
    });
    mockListenerApi({
      [`${LISTENER_URL}/rules`]: { body: { rules: [rule, createDefaultRule()] } },
    });
    renderApp(ec2Paths.loadBalancer('web', { listenerId: LISTENER_ID }));
    expect(await screen.findByText('URL rewrite: ^/old to /new')).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('radio', { name: 'Select rule 10' }));
    await user.click(screen.getByRole('button', { name: 'Edit rule' }));

    // Assert
    expect(
      await screen.findByText('This rule rewrites the request before it runs the action'),
    ).toBeInTheDocument();
    expect(screen.getByText('URL rewrite: ^/old to /new')).toBeInTheDocument();
  });

  it('should show a regular expression and keep it when another value is added', async () => {
    // Arrange
    const user = userEvent.setup();
    const [condition] = createRule().conditions;
    const regexCondition = { ...condition!, values: ['^/v[0-9]+$'], isRegex: true };
    const fetchMock = mockListenerApi({
      [`${LISTENER_URL}/rules`]: {
        body: { rules: [createRule({ conditions: [regexCondition] }), createDefaultRule()] },
      },
    });
    renderApp(ec2Paths.loadBalancer('web', { listenerId: LISTENER_ID }));
    const row = (await screen.findByRole('radio', { name: 'Select rule 10' })).closest('tr')!;
    expect(row).toHaveTextContent('Path pattern matches the regular expression ^/v[0-9]+$');
    await user.click(within(row).getByRole('radio'));
    await user.click(screen.getByRole('button', { name: 'Edit rule' }));

    // Act
    expect(await screen.findByLabelText('Path value 1')).toHaveValue('^/v[0-9]+$');
    expect(screen.getByRole('radio', { name: 'Regex matching' })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Add Path value' }));
    setValue('Path value 2', '^/beta/');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully saved the rule.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', `${LISTENER_URL}/rules/${RULE_ID}`)).toEqual([
      {
        conditions: [{ field: 'path-pattern', values: ['^/v[0-9]+$', '^/beta/'], isRegex: true }],
      },
    ]);
  });

  it('should say the limit once a rule has all the condition values it can have', async () => {
    // Arrange
    const user = userEvent.setup();
    mockListenerApi({
      [`${LISTENER_URL}/rules`]: {
        body: {
          rules: [
            createRule({
              conditions: [{ ...createRule().conditions[0]!, values: ['/1', '/2', '/3', '/4'] }],
            }),
            createDefaultRule(),
          ],
        },
      },
    });
    renderApp(listenerPaths.editRule('web', LISTENER_ID, RULE_ID));
    expect(await screen.findByText('You can add up to 1 more condition value.')).toBeVisible();

    // Act
    await user.click(screen.getByRole('button', { name: /^Add .*value/ }));

    // Assert
    expect(screen.getByText('A rule can have up to 5 condition values.')).toBeVisible();
  });

  it('should send only the priorities that changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockListenerApi({
      [`${LISTENER_URL}/rules`]: {
        body: {
          rules: [
            createRule(),
            createRule({ ruleId: 'aa01', priority: '20' }),
            createDefaultRule(),
          ],
        },
      },
    });
    renderApp(listenerPaths.reprioritizeRules('web', LISTENER_ID));
    const second = await screen.findByLabelText('Priority of the rule with priority 20');
    changeTo(second, '10');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findAllByText('This priority is in use.')).toHaveLength(2);
    changeTo(second, '5');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully saved the rule priorities.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${LISTENER_URL}/rule-priorities`)).toEqual([
      { priorities: [{ ruleId: 'aa01', priority: 5 }] },
    ]);
  });
});

describe('Reprioritize rules', () => {
  it('should show the current rules when another one has got the priority meanwhile', async () => {
    // Arrange
    const user = userEvent.setup();
    let rules = [createRule(), createDefaultRule()];
    mockListenerApi({
      [`${LISTENER_URL}/rules`]: () => ({ body: { rules } }),
      [`PUT ${LISTENER_URL}/rule-priorities`]: () => {
        rules = [createRule({ ruleId: 'aa01', priority: '5' }), ...rules];
        return {
          status: 400,
          body: errorBody('PriorityInUseException', 'Another rule has the priority 5.'),
        };
      },
    });
    renderApp(listenerPaths.reprioritizeRules('web', LISTENER_ID));
    changeTo(await screen.findByLabelText('Priority of the rule with priority 10'), '5');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Another rule has the priority 5.')).toBeInTheDocument();
    expect(await screen.findAllByText('This priority is in use.')).toHaveLength(2);
    expect(screen.getByLabelText('Priority of the rule with priority 5')).toHaveValue(5);
  });
});

describe('Listener certificates', () => {
  const otherArn = `${CERTIFICATE_ARN}-other`;
  const certificatesUrl = `${LISTENER_URL}/certificates`;

  function mockHttpsApi() {
    return mockListenerApi({
      [LISTENERS_URL]: { body: { listeners: [HTTPS_LISTENER] } },
      [certificatesUrl]: {
        body: {
          certificates: [
            { certificateArn: CERTIFICATE_ARN, isDefault: true },
            { certificateArn: otherArn, isDefault: false },
          ],
        },
      },
      [`POST ${certificatesUrl}`]: { status: 204 },
      [`POST ${certificatesUrl}/remove`]: { status: 204 },
    });
  }

  it('should remove a certificate that is not the default one', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockHttpsApi();
    renderApp(ec2Paths.loadBalancer('web', { listenerId: LISTENER_ID }));
    await user.click(
      await screen.findByRole('checkbox', { name: `Select certificate ${otherArn}` }),
    );
    expect(
      screen.getByRole('checkbox', { name: `Select certificate ${CERTIFICATE_ARN}` }),
    ).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Remove certificates' }));

    // Act
    await user.click(dialog.getByRole('button', { name: 'Remove' }));

    // Assert
    expect(await screen.findByText('Successfully removed the certificates.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${certificatesUrl}/remove`)).toEqual([
      { certificateArns: [otherArn] },
    ]);
  });

  it('should refuse to add a certificate that the listener has', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockHttpsApi();
    renderApp(ec2Paths.loadBalancer('web', { listenerId: LISTENER_ID }));
    await user.click(await screen.findByRole('button', { name: 'Add certificate' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Add certificate' }));
    await user.click(await dialog.findByRole('button', { name: /Certificate \(from ACM\)/ }));
    await user.click(await screen.findByRole('option', { name: /app\.example\.com/ }));

    // Act
    await user.click(dialog.getByRole('button', { name: 'Add certificate' }));

    // Assert
    expect(
      await screen.findByText('The listener already has this certificate.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', certificatesUrl)).toEqual([]);
  });
});

describe('A certificate that the listener has got meanwhile', () => {
  it('should be refused at the certificate field and show in the list', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'The listener already has this certificate.';
    const url = `${LISTENER_URL}/certificates`;
    let certificates = [{ certificateArn: `${CERTIFICATE_ARN}-default`, isDefault: true }];
    mockListenerApi({
      [LISTENERS_URL]: { body: { listeners: [HTTPS_LISTENER] } },
      [url]: () => ({ body: { certificates } }),
      [`POST ${url}`]: () => {
        certificates = [...certificates, { certificateArn: CERTIFICATE_ARN, isDefault: false }];
        return { status: 409, body: errorBody('DuplicateListenerCertificate', message) };
      },
    });
    renderApp(ec2Paths.loadBalancer('web', { listenerId: LISTENER_ID }));
    await user.click(await screen.findByRole('button', { name: 'Add certificate' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Add certificate' }));
    const field = await dialog.findByRole('button', { name: /Certificate \(from ACM\)/ });
    await user.click(field);
    await user.click(await screen.findByRole('option', { name: /app\.example\.com/ }));

    // Act
    await user.click(dialog.getByRole('button', { name: 'Add certificate' }));

    // Assert
    expect(await dialog.findByText(message)).toBeVisible();
    await waitFor(() => expect(field).toHaveFocus());
    expect(screen.queryByText('Failed to add the certificate')).not.toBeInTheDocument();
    expect(
      await screen.findByRole('checkbox', { name: `Select certificate ${CERTIFICATE_ARN}` }),
    ).toBeInTheDocument();
  });
});

describe('Classic listener', () => {
  it('should say at the port field that a listener has got the port meanwhile', async () => {
    // Arrange
    const user = userEvent.setup();
    mockListenerApi({
      [loadBalancingUrls.classic('old')]: { body: { loadBalancer: createClassicLoadBalancer() } },
      [`POST ${loadBalancingUrls.classic('old', '/listeners')}`]: PORT_TAKEN,
    });
    renderApp(ec2Paths.loadBalancer('old', { classic: true }));
    await user.click(await screen.findByRole('button', { name: 'Add listener' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Add listener' }));
    const port = dialog.getByLabelText('Listener port');
    changeTo(port, '8080');

    // Act
    await user.click(dialog.getByRole('button', { name: 'Add' }));

    // Assert
    await waitFor(() => expect(port).toHaveFocus());
    expect(port).toHaveAccessibleDescription(expect.stringContaining(PORT_TAKEN_MESSAGE));
    expect(screen.queryByText('Failed to add the listener')).not.toBeInTheDocument();
  });

  it('should add an HTTPS listener and keep the instance protocol on the same layer', async () => {
    // Arrange
    const user = userEvent.setup();
    const url = loadBalancingUrls.classic('old', '/listeners');
    const fetchMock = mockListenerApi({
      [loadBalancingUrls.classic('old')]: { body: { loadBalancer: createClassicLoadBalancer() } },
      [`POST ${url}`]: { status: 204 },
    });
    renderApp(ec2Paths.loadBalancer('old', { classic: true }));
    await user.click(await screen.findByRole('button', { name: 'Add listener' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Add listener' }));
    await user.click(dialog.getByRole('button', { name: /Listener protocol/ }));
    await user.click(await screen.findByRole('option', { name: 'HTTPS' }));
    setValue('Listener port', '443');
    await user.click(await dialog.findByRole('button', { name: /Certificate \(from ACM\)/ }));
    await user.click(await screen.findByRole('option', { name: /app\.example\.com/ }));
    await user.click(dialog.getByRole('button', { name: /Instance protocol/ }));
    expect(await screen.findByRole('option', { name: 'HTTPS' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'TCP' })).not.toBeInTheDocument();
    await user.keyboard('{Escape}');

    // Act
    await user.click(dialog.getByRole('button', { name: 'Add' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', url)).toEqual([
        {
          protocol: 'HTTPS',
          port: 443,
          instanceProtocol: 'HTTP',
          instancePort: 80,
          certificateArn: CERTIFICATE_ARN,
        },
      ]),
    );
  });
});
