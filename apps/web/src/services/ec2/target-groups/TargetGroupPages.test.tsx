import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { doubleClickNext } from '../../../test/double-click';
import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import {
  ALB_ARN,
  createListener,
  createLoadBalancer,
  createInstanceOption,
  createTargetGroup,
  INSTANCE_ID,
  loadBalancingUrls,
  networkLookups,
  VPC_ID,
} from '../load-balancers/load-balancing-test-data';

const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:hello';
const FUNCTIONS_PATH = '/api/lambda/functions';
const FUNCTIONS = {
  body: {
    functions: [{ functionName: 'hello', functionArn: FUNCTION_ARN, runtime: 'nodejs22.x' }],
  },
};

const TARGETS = [
  {
    id: INSTANCE_ID,
    port: 80,
    availabilityZone: null,
    state: 'healthy',
    reason: null,
    description: null,
  },
  {
    id: 'i-00000000000000024',
    port: 80,
    availabilityZone: null,
    state: 'draining',
    reason: 'Target.DeregistrationInProgress',
    description: 'Target deregistration is in progress',
  },
];

describe('TargetGroupListPage', () => {
  it('should list target groups with the names of their load balancers', async () => {
    // Arrange
    mockApi({
      [loadBalancingUrls.targetGroups]: {
        body: {
          targetGroups: [
            createTargetGroup({
              loadBalancers: [{ arn: ALB_ARN, name: 'web', type: 'application' }],
            }),
            createTargetGroup({ name: 'spare', arn: `${ALB_ARN}-spare` }),
          ],
        },
      },
    });

    // Act
    renderApp(ec2Paths.targetGroups);

    // Assert
    const row = (await screen.findByRole('link', { name: 'web-tg' })).closest('tr');
    expect(within(row as HTMLElement).getByRole('link', { name: 'web' })).toHaveAttribute(
      'href',
      ec2Paths.loadBalancer('web'),
    );
    expect(screen.getByText('None associated')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /Target groups/ })).toHaveTextContent(
      '(2)',
    );
  });

  it('should delete the selected target group', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi({
      [loadBalancingUrls.targetGroups]: () => ({
        body: { targetGroups: isDeleted ? [] : [createTargetGroup()] },
      }),
      [loadBalancingUrls.targetGroup('web-tg', '/targets')]: { body: { targets: [] } },
      [`DELETE ${loadBalancingUrls.targetGroup('web-tg')}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(ec2Paths.targetGroups);
    await user.click(await screen.findByRole('checkbox', { name: 'Select web-tg' }));
    await user.click(screen.getByRole('button', { name: 'Actions for target groups' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Delete target group' }));

    // Act
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Successfully deleted target group web-tg')).toBeInTheDocument();
  });

  it('should show the error when a listener still uses the group', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [loadBalancingUrls.targetGroups]: { body: { targetGroups: [createTargetGroup()] } },
      [`DELETE ${loadBalancingUrls.targetGroup('web-tg')}`]: {
        status: 409,
        body: errorBody('CONFLICT', 'Target group is currently in use by a listener or a rule'),
      },
      [loadBalancingUrls.targetGroup('web-tg', '/targets')]: { body: { targets: [] } },
    });
    renderApp(ec2Paths.targetGroups);
    await user.click(await screen.findByRole('checkbox', { name: 'Select web-tg' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions for target groups' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    await user.click(
      within(screen.getByRole('dialog', { name: 'Delete target group' })).getByRole('button', {
        name: 'Delete',
      }),
    );

    // Assert
    expect(
      await screen.findByText('Target group is currently in use by a listener or a rule'),
    ).toBeInTheDocument();
  });
});

describe('CreateTargetGroupPage', () => {
  it('should create an instance target group with a pending target', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...networkLookups,
      [loadBalancingUrls.instances]: { body: { instances: [createInstanceOption()] } },
      [`POST ${loadBalancingUrls.targetGroups}`]: {
        status: 201,
        body: { targetGroup: createTargetGroup() },
      },
      [loadBalancingUrls.targetGroup('web-tg')]: { body: { targetGroup: createTargetGroup() } },
      [loadBalancingUrls.targetGroup('web-tg', '/targets')]: { body: { targets: [] } },
    });
    renderApp(ec2Paths.createTargetGroup);
    await user.type(await screen.findByLabelText('Target group name'), 'web-tg');
    await screen.findByText(`${VPC_ID} (default)`);
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('checkbox', { name: `Select ${INSTANCE_ID}` }));
    await user.clear(screen.getByLabelText('Ports for the selected instances'));
    await user.type(screen.getByLabelText('Ports for the selected instances'), '8080');
    await user.click(screen.getByRole('button', { name: 'Include as pending below' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create target group' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', loadBalancingUrls.targetGroups)).toEqual([
        {
          name: 'web-tg',
          targetType: 'instance',
          protocol: 'HTTP',
          port: 80,
          protocolVersion: 'HTTP1',
          ipAddressType: 'ipv4',
          vpcId: VPC_ID,
          healthCheck: {
            protocol: 'HTTP',
            port: 'traffic-port',
            path: '/',
            healthyThreshold: 5,
            unhealthyThreshold: 2,
            timeout: 5,
            interval: 30,
            successCodes: '200',
          },
          tags: [],
          targets: [{ id: INSTANCE_ID, port: 8080 }],
        },
      ]),
    );
    expect(
      await screen.findByText('Successfully created target group: web-tg'),
    ).toBeInTheDocument();
  });

  it('should create nothing for a double click on "Next" before the review', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...networkLookups,
      [loadBalancingUrls.instances]: { body: { instances: [createInstanceOption()] } },
      [`POST ${loadBalancingUrls.targetGroups}`]: {
        status: 201,
        body: { targetGroup: createTargetGroup() },
      },
    });
    renderApp(ec2Paths.createTargetGroup);
    await user.type(await screen.findByLabelText('Target group name'), 'web-tg');
    await screen.findByText(`${VPC_ID} (default)`);
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByRole('checkbox', { name: `Select ${INSTANCE_ID}` });

    // Act
    await doubleClickNext('Create target group');

    // Assert
    expect(await screen.findByRole('button', { name: 'Create target group' })).toBeEnabled();
    expect(getRequestBodies(fetchMock, 'POST', loadBalancingUrls.targetGroups)).toEqual([]);
  });

  it('should give a gRPC group its own codes, and the HTTP ones back after it', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ ...networkLookups, [loadBalancingUrls.instances]: { body: { instances: [] } } });
    renderApp(ec2Paths.createTargetGroup);
    const codes = await screen.findByLabelText('Success codes');
    const path = screen.getByLabelText('Health check path');
    await user.clear(path);
    await user.type(path, '/ready');
    await user.click(screen.getByRole('radio', { name: 'HTTP2' }));
    expect(path).toHaveValue('/ready');

    // Act
    await user.click(screen.getByRole('radio', { name: 'gRPC' }));

    // Assert
    expect(codes).toHaveValue('12');
    expect(path).toHaveValue('/AWS.ALB/healthcheck');
    await user.click(screen.getByRole('radio', { name: 'HTTP1' }));
    expect(codes).toHaveValue('200');
    expect(path).toHaveValue('/');
  });

  it('should create a Lambda target group with health checks and its function', async () => {
    // Arrange
    const user = userEvent.setup();
    const lambdaGroup = createTargetGroup({ name: 'fn', targetType: 'lambda', vpcId: null });
    const fetchMock = mockApi({
      ...networkLookups,
      [FUNCTIONS_PATH]: FUNCTIONS,
      [`POST ${loadBalancingUrls.targetGroups}`]: {
        status: 201,
        body: { targetGroup: lambdaGroup },
      },
      [loadBalancingUrls.targetGroup('fn')]: { body: { targetGroup: lambdaGroup } },
      [loadBalancingUrls.targetGroup('fn', '/targets')]: { body: { targets: [] } },
    });
    renderApp(ec2Paths.createTargetGroup);
    await user.click(await screen.findByRole('radio', { name: /^Lambda function/ }));
    await user.type(screen.getByLabelText('Target group name'), 'fn');
    await user.click(screen.getByRole('checkbox', { name: 'Enable health checks' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    const functionInput = await screen.findByRole('combobox', { name: /Lambda function/ });
    await user.type(functionInput, 'hello');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(
      await screen.findByText('Choose a function or enter a Lambda function ARN.'),
    ).toBeInTheDocument();
    await user.clear(functionInput);
    await user.type(functionInput, FUNCTION_ARN);
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create target group' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', loadBalancingUrls.targetGroups)).toEqual([
        {
          name: 'fn',
          targetType: 'lambda',
          healthCheck: {
            enabled: true,
            path: '/',
            healthyThreshold: 5,
            unhealthyThreshold: 2,
            timeout: 30,
            interval: 35,
            successCodes: '200',
          },
          tags: [],
          targets: [{ id: FUNCTION_ARN }],
        },
      ]),
    );
  });

  it('should warn about a load balancer without a listener on the port of the group', async () => {
    // Arrange
    const user = userEvent.setup();
    const albGroup = createTargetGroup({ name: 'front', targetType: 'alb', protocol: 'TCP' });
    const fetchMock = mockApi({
      ...networkLookups,
      [loadBalancingUrls.loadBalancers]: { body: { loadBalancers: [createLoadBalancer()] } },
      [loadBalancingUrls.elbv2('web', '/listeners')]: {
        body: { listeners: [createListener({ port: 8080 })] },
      },
      [`POST ${loadBalancingUrls.targetGroups}`]: { status: 201, body: { targetGroup: albGroup } },
      [loadBalancingUrls.targetGroup('front')]: { body: { targetGroup: albGroup } },
      [loadBalancingUrls.targetGroup('front', '/targets')]: { body: { targets: [] } },
    });
    renderApp(ec2Paths.createTargetGroup);
    await user.click(await screen.findByRole('radio', { name: /^Application Load Balancer/ }));
    await user.type(screen.getByLabelText('Target group name'), 'front');
    await screen.findByText(`${VPC_ID} (default)`);
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Act
    await user.click(await screen.findByRole('button', { name: /^Application Load Balancer/ }));
    await user.click(await screen.findByRole('option', { name: 'web' }));

    // Assert
    expect(await screen.findByText(/web has no listener on port 80/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('button', { name: 'Create target group' }));
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', loadBalancingUrls.targetGroups)).toMatchObject([
        {
          targetType: 'alb',
          protocol: 'TCP',
          healthCheck: { protocol: 'HTTP', timeout: 6 },
          targets: [{ id: ALB_ARN, port: 80 }],
        },
      ]),
    );
  });

  it('should ask for the target control port when the target optimizer is on', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...networkLookups,
      [loadBalancingUrls.instances]: { body: { instances: [] } },
    });
    renderApp(ec2Paths.createTargetGroup);
    await user.type(await screen.findByLabelText('Target group name'), 'web-tg');
    await screen.findByText(`${VPC_ID} (default)`);
    await user.click(screen.getByRole('radio', { name: 'On' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Assert
    expect(screen.getByLabelText('Target control port')).toBeInvalid();
    await user.type(screen.getByLabelText('Target control port'), '9000');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('button', { name: 'Next' }));
    expect(
      await screen.findByText('Target optimizer: On, target control port 9000'),
    ).toBeInTheDocument();
  });

  it('should drop the pending targets when the target type changes', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...networkLookups,
      [loadBalancingUrls.instances]: { body: { instances: [createInstanceOption()] } },
    });
    renderApp(ec2Paths.createTargetGroup);
    await user.type(await screen.findByLabelText('Target group name'), 'web-tg');
    await screen.findByText(`${VPC_ID} (default)`);
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('checkbox', { name: `Select ${INSTANCE_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Include as pending below' }));
    await user.click(screen.getByRole('button', { name: 'Previous' }));

    // Act
    await user.click(await screen.findByRole('radio', { name: /^IP addresses/ }));
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Assert
    expect(await screen.findByText('No pending targets')).toBeInTheDocument();
  });

  it('should go back to the name field when the name is taken', async () => {
    // Arrange
    const message = "A target group named 'web-tg' already exists. Enter another name.";
    const user = userEvent.setup();
    mockApi({
      ...networkLookups,
      [loadBalancingUrls.instances]: { body: { instances: [] } },
      [`POST ${loadBalancingUrls.targetGroups}`]: {
        status: 409,
        body: { error: { code: 'DuplicateTargetGroupName', message } },
      },
    });
    renderApp(ec2Paths.createTargetGroup);
    await user.type(await screen.findByLabelText('Target group name'), 'web-tg');
    await screen.findByText(`${VPC_ID} (default)`);
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('button', { name: 'Next' }));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create target group' }));

    // Assert
    const nameField = await screen.findByLabelText('Target group name');
    expect(nameField).toHaveAccessibleDescription(new RegExp(message));
    await waitFor(() => expect(nameField).toHaveFocus());
    expect(screen.queryByText('Failed to create target group')).not.toBeInTheDocument();
  });

  it('should stay on step 1 until the name is valid', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ ...networkLookups });
    renderApp(ec2Paths.createTargetGroup);
    await user.type(await screen.findByLabelText('Target group name'), '-bad');

    // Act
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Assert
    expect(
      await screen.findByText(
        "Use only a-z, A-Z, 0-9 and hyphens, and don't begin or end with a hyphen.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText('Available instances')).not.toBeInTheDocument();
  });
});

describe('TargetGroupDetailPage', () => {
  function mockDetailApi() {
    return mockApi({
      ...networkLookups,
      [loadBalancingUrls.targetGroup('web-tg')]: { body: { targetGroup: createTargetGroup() } },
      [loadBalancingUrls.targetGroup('web-tg', '/targets')]: { body: { targets: TARGETS } },
      [loadBalancingUrls.instances]: { body: { instances: [createInstanceOption()] } },
      [`POST ${loadBalancingUrls.targetGroup('web-tg', '/targets/deregister')}`]: { status: 204 },
    });
  }

  it('should show the target health and the counts', async () => {
    // Arrange
    mockDetailApi();

    // Act
    renderApp(ec2Paths.targetGroup('web-tg'));

    // Assert
    expect(await screen.findByText('Target deregistration is in progress')).toBeInTheDocument();
    expect(screen.getAllByText('Healthy')).toHaveLength(2);
    expect(screen.getByText('web-1')).toBeInTheDocument();
    // The count label and the status of the draining target
    expect(screen.getAllByText('Draining')).toHaveLength(2);
  });

  it('should deregister the selected targets with their ports', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailApi();
    renderApp(ec2Paths.targetGroup('web-tg'));
    await user.click(await screen.findByRole('checkbox', { name: `Select ${INSTANCE_ID}` }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Deregister' }));

    // Assert
    await waitFor(() =>
      expect(
        getRequestBodies(
          fetchMock,
          'POST',
          loadBalancingUrls.targetGroup('web-tg', '/targets/deregister'),
        ),
      ).toEqual([{ targets: [{ id: INSTANCE_ID, port: 80 }] }]),
    );
    expect(await screen.findByText('Successfully deregistered 1 target.')).toBeInTheDocument();
  });

  describe('with a Lambda function as the target', () => {
    const lambdaGroup = createTargetGroup({
      targetType: 'lambda',
      protocol: null,
      port: null,
      vpcId: null,
      healthCheck: {
        enabled: false,
        protocol: null,
        port: null,
        path: '/',
        healthyThreshold: 5,
        unhealthyThreshold: 2,
        timeout: 30,
        interval: 35,
        successCodes: '200',
      },
    });

    it('should register the function and allow only one', async () => {
      // Arrange
      const user = userEvent.setup();
      let isRegistered = false;
      const fetchMock = mockApi({
        [loadBalancingUrls.targetGroup('web-tg')]: { body: { targetGroup: lambdaGroup } },
        [loadBalancingUrls.instances]: { body: { instances: [] } },
        [FUNCTIONS_PATH]: FUNCTIONS,
        [loadBalancingUrls.targetGroup('web-tg', '/targets')]: () => ({
          body: { targets: isRegistered ? [{ ...TARGETS[0], id: FUNCTION_ARN, port: null }] : [] },
        }),
        [`POST ${loadBalancingUrls.targetGroup('web-tg', '/targets')}`]: () => {
          isRegistered = true;
          return { status: 204 };
        },
      });
      renderApp(ec2Paths.targetGroup('web-tg'));
      await user.click(await screen.findByRole('button', { name: 'Register targets' }));
      const dialog = within(screen.getByRole('dialog', { name: 'Register target' }));
      await user.click(dialog.getByRole('combobox', { name: 'Lambda function' }));
      await user.click(await dialog.findByRole('option', { name: /hello/ }));

      // Act
      await user.click(dialog.getByRole('button', { name: 'Register target' }));

      // Assert
      expect(await screen.findByText('Successfully registered the target.')).toBeInTheDocument();
      expect(
        getRequestBodies(fetchMock, 'POST', loadBalancingUrls.targetGroup('web-tg', '/targets')),
      ).toEqual([{ targets: [{ id: FUNCTION_ARN }] }]);
      expect(await screen.findByRole('link', { name: 'hello' })).toHaveAttribute(
        'href',
        '/lambda/functions/hello',
      );
      expect(screen.getByRole('button', { name: 'Register targets' })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
    });

    it('should say in the dialog why the function was not registered', async () => {
      // Arrange
      const user = userEvent.setup();
      const message = 'elasticloadbalancing may not invoke the function.';
      mockApi({
        [loadBalancingUrls.targetGroup('web-tg')]: { body: { targetGroup: lambdaGroup } },
        [loadBalancingUrls.instances]: { body: { instances: [] } },
        [FUNCTIONS_PATH]: FUNCTIONS,
        [loadBalancingUrls.targetGroup('web-tg', '/targets')]: { body: { targets: [] } },
        [`POST ${loadBalancingUrls.targetGroup('web-tg', '/targets')}`]: {
          status: 400,
          body: errorBody('AccessDenied', message),
        },
      });
      renderApp(ec2Paths.targetGroup('web-tg'));
      await user.click(await screen.findByRole('button', { name: 'Register targets' }));
      const dialog = within(screen.getByRole('dialog', { name: 'Register target' }));
      await user.click(dialog.getByRole('combobox', { name: 'Lambda function' }));
      await user.click(await dialog.findByRole('option', { name: /hello/ }));

      // Act
      await user.click(dialog.getByRole('button', { name: 'Register target' }));

      // Assert
      await expectErrorInDialog('Register target', {
        header: 'Failed to register the target',
        message,
      });
    });

    it('should turn the health checks on', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [loadBalancingUrls.targetGroup('web-tg')]: { body: { targetGroup: lambdaGroup } },
        [loadBalancingUrls.instances]: { body: { instances: [] } },
        [loadBalancingUrls.targetGroup('web-tg', '/targets')]: { body: { targets: [] } },
        [`PATCH ${loadBalancingUrls.targetGroup('web-tg', '/health-check')}`]: { status: 204 },
      });
      renderApp(ec2Paths.targetGroup('web-tg'));
      await user.click(await screen.findByRole('tab', { name: 'Health checks' }));
      await user.click(screen.getByRole('button', { name: 'Edit' }));
      const dialog = within(screen.getByRole('dialog', { name: 'Edit health check settings' }));

      // Act
      await user.click(dialog.getByRole('checkbox', { name: 'Enable health checks' }));
      await user.click(dialog.getByRole('button', { name: 'Save changes' }));

      // Assert
      await waitFor(() =>
        expect(
          getRequestBodies(
            fetchMock,
            'PATCH',
            loadBalancingUrls.targetGroup('web-tg', '/health-check'),
          ),
        ).toEqual([{ healthCheck: { enabled: true } }]),
      );
    });
  });
});
