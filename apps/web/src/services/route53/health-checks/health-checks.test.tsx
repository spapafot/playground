import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import type { HealthCheckSource } from '../route53-types';
import {
  alarmCheck,
  calculatedCheck,
  CHECK_ID,
  CHECK_PATH,
  CHECK_URL,
  healthCheck,
  healthCheckRoutes,
  healthCheckSource,
  healthStatus,
} from './health-check-test-data';

const LIST_URL = '/api/route53/health-checks';
const LIST_PATH = '/route53/health-checks';
const SOURCES_URL = '/api/route53/health-check-sources';

function setUser() {
  return userEvent.setup();
}

describe('HealthChecksPage', () => {
  it('should list health checks with what they look at and their status', async () => {
    // Arrange
    mockApi(
      healthCheckRoutes({
        checks: [healthCheck(), calculatedCheck(), alarmCheck({ isDisabled: true })],
        statuses: [
          healthStatus(),
          healthStatus({ healthCheckId: 'calculated-1', isHealthy: false, history: [] }),
        ],
      }),
    );

    // Act
    renderApp(LIST_PATH);

    // Assert
    const endpoint = await screen.findByRole('row', { name: new RegExp(CHECK_ID) });
    expect(within(endpoint).getByText('https://www.example.com:443/status')).toBeInTheDocument();
    expect(await within(endpoint).findByText('Healthy')).toBeInTheDocument();
    expect(
      within(endpoint).getByRole('img', { name: 'Healthy in 1 of 2 half hours' }),
    ).toBeInTheDocument();
    const calculated = screen.getByRole('row', { name: /calculated-1/ });
    expect(within(calculated).getByText('1 of 2 health checks')).toBeInTheDocument();
    expect(within(calculated).getByText('Unhealthy')).toBeInTheDocument();
    const alarm = screen.getByRole('row', { name: /alarm-1/ });
    expect(within(alarm).getByText('too-many-errors')).toBeInTheDocument();
    expect(within(alarm).getByText('Disabled')).toBeInTheDocument();
    expect(within(alarm).getByText('Unknown')).toBeInTheDocument();
  });

  it('should show a health check that somebody else created meanwhile', async () => {
    // Arrange
    let reads = 0;
    mockApi({
      ...healthCheckRoutes({ checks: [] }),
      [LIST_URL]: () => {
        reads += 1;
        return { body: { healthChecks: reads === 1 ? [] : [healthCheck()] } };
      },
    });

    // Act
    renderApp(LIST_PATH);

    // Assert
    expect(await screen.findByText('No health checks')).toBeInTheDocument();
    expect(
      await screen.findByRole('row', { name: new RegExp(CHECK_ID) }, { timeout: 12_000 }),
    ).toBeInTheDocument();
  }, 20_000);

  it('should offer to create the first health check', async () => {
    mockApi(healthCheckRoutes({ checks: [] }));

    renderApp(LIST_PATH);

    expect(await screen.findByText('No health checks')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Create health check' })).toHaveLength(2);
  });

  it('should open the metrics of a health check in a panel that cannot be moved', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(healthCheckRoutes({ checks: [healthCheck()] }));
    renderApp(LIST_PATH);

    // Act
    await user.click(await screen.findByRole('checkbox', { name: /shop/ }));

    // Assert
    expect(await screen.findByRole('button', { name: 'Close panel' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Split panel preferences' }),
    ).not.toBeInTheDocument();
  });

  it('should show why the list failed and read it again', async () => {
    // Arrange
    const user = setUser();
    let isFailing = true;
    mockApi({
      ...healthCheckRoutes({ checks: [healthCheck()] }),
      [LIST_URL]: () =>
        isFailing
          ? { status: 500, body: errorBody('InternalError', 'The emulator is busy') }
          : { body: { healthChecks: [healthCheck()] } },
    });
    renderApp(LIST_PATH);
    expect(await screen.findByText(/The emulator is busy/)).toBeInTheDocument();

    // Act
    isFailing = false;
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    // Assert
    expect(await screen.findByRole('link', { name: CHECK_ID })).toBeInTheDocument();
  });

  it('should disable a health check from its row', async () => {
    // Arrange
    const user = setUser();
    const state = { checks: [healthCheck()] };
    const fetchMock = mockApi({
      ...healthCheckRoutes(state),
      [`${CHECK_URL}/switches`]: () => {
        state.checks = [healthCheck({ isDisabled: true })];
        return { status: 204 };
      },
    });
    renderApp(LIST_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Actions for shop' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Disable' }));
    const dialog = await screen.findByRole('dialog', { name: 'Disable health check shop?' });
    await user.click(within(dialog).getByRole('button', { name: 'Disable' }));

    // Assert
    expect(await screen.findByText('Health check shop was disabled.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${CHECK_URL}/switches`)).toEqual([
      { isDisabled: true },
    ]);
  });
});

describe('CreateHealthCheckPage', () => {
  it('should create a health check of a domain name with its tags', async () => {
    // Arrange
    const user = setUser();
    const fetchMock = mockApi({
      ...healthCheckRoutes({ checks: [healthCheck()] }),
      [LIST_URL]: ({ method }) =>
        method === 'POST'
          ? { status: 201, body: { healthCheck: healthCheck() } }
          : { body: { healthChecks: [healthCheck()] } },
    });
    renderApp(`${LIST_PATH}/create`);

    // Act
    await user.type(await screen.findByRole('textbox', { name: /^Name/ }), 'shop');
    await user.click(screen.getByRole('radio', { name: /^Public endpoint/ }));
    await user.click(screen.getByRole('radio', { name: 'Domain name' }));
    await user.type(screen.getByRole('textbox', { name: /^Domain name/ }), 'localhost:9301/status');
    await user.click(screen.getByRole('checkbox', { name: /^Invert health check status/ }));
    await user.click(screen.getByRole('button', { name: 'Create health check' }));

    // Assert
    expect(await screen.findByText('Health check shop was created.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', LIST_URL)).toEqual([
      {
        tags: { Name: 'shop' },
        settings: {
          type: 'HTTP',
          isPrivateEndpoint: false,
          healthCheckSourceId: null,
          ipAddress: null,
          domainName: 'localhost',
          port: 9301,
          path: '/status',
          searchString: null,
          requestInterval: 30,
          failureThreshold: 3,
          measuresLatency: false,
          sendsServerName: false,
          regions: [],
          isInverted: true,
          isDisabled: false,
          childHealthCheckIds: [],
          healthThreshold: null,
          alarm: null,
          insufficientDataStatus: null,
        },
      },
    ]);
  });

  it('should send nothing while a field has an error', async () => {
    // Arrange
    const user = setUser();
    const fetchMock = mockApi(healthCheckRoutes({ checks: [] }));
    renderApp(`${LIST_PATH}/create`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create health check' }));

    // Assert
    expect(await screen.findByText('Choose a resource.')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /^Public endpoint/ }));
    await user.click(screen.getByRole('button', { name: 'Create health check' }));
    expect(await screen.findByText(/^Enter an IP address/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', LIST_URL)).toEqual([]);
  });

  it('should show the reason of the emulator and keep what was entered', async () => {
    // Arrange
    const user = setUser();
    mockApi({
      ...healthCheckRoutes({ checks: [] }),
      [LIST_URL]: ({ method }) =>
        method === 'POST'
          ? { status: 400, body: errorBody('InvalidInput', 'The IP address is private.') }
          : { body: { healthChecks: [] } },
    });
    renderApp(`${LIST_PATH}/create`);

    // Act
    await user.click(await screen.findByRole('radio', { name: /^Public endpoint/ }));
    await user.type(screen.getByRole('textbox', { name: /^IP address/ }), '192.0.2.44:80');
    await user.click(screen.getByRole('button', { name: 'Create health check' }));

    // Assert
    expect(await screen.findByText(/The IP address is private\./)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /^IP address/ })).toHaveValue('192.0.2.44:80');
  });

  it('should offer a private endpoint only the sources that are available', async () => {
    // Arrange
    const user = setUser();
    mockApi(
      healthCheckRoutes({
        checks: [],
        sources: [
          healthCheckSource(),
          healthCheckSource({ id: 'source-2', name: 'late', status: 'CREATE_IN_PROGRESS' }),
        ],
      }),
    );
    renderApp(`${LIST_PATH}/create`);

    // Act
    await user.click(await screen.findByRole('radio', { name: /^Private endpoint/ }));
    await user.click(screen.getByRole('button', { name: /^Health check source/ }));

    // Assert
    expect(await screen.findByRole('option', { name: /inside/ })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('option', { name: /late/ })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByText('Health checker Regions')).not.toBeInTheDocument();
  });
});

describe('EditHealthCheckPage', () => {
  it('should send the stored settings with only the change of the user', async () => {
    // Arrange
    const user = setUser();
    const fetchMock = mockApi({
      ...healthCheckRoutes({ checks: [healthCheck()] }),
      [CHECK_URL]: ({ method }) =>
        method === 'PUT' ? { status: 204 } : { body: { healthCheck: healthCheck() } },
    });
    renderApp(`${CHECK_PATH}/edit`);

    // Act
    fireEvent.change(await screen.findByRole('spinbutton', { name: /^Failure threshold/ }), {
      target: { value: '2' },
    });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Health check shop was updated.')).toBeInTheDocument();
    const [body] = getRequestBodies(fetchMock, 'PUT', CHECK_URL) as [
      { name: string; settings: object; loaded: { name: string; settings: object } },
    ];
    expect(body.settings).toEqual({ ...body.loaded.settings, failureThreshold: 2 });
    expect(healthCheck()).toMatchObject(body.loaded.settings);
    expect(body.name).toBe('shop');
  });

  it('should not offer to change what Route 53 fixes at the creation', async () => {
    mockApi(healthCheckRoutes({ checks: [healthCheck()] }));

    renderApp(`${CHECK_PATH}/edit`);

    expect(await screen.findByRole('button', { name: /Protocol/ })).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'IP address' })).toBeDisabled();
    expect(screen.getByRole('radio', { name: /^Fast/ })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: /^String matching/ })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: /^Latency graphs/ })).toBeDisabled();
  });

  it('should show the new state and keep the change after somebody else saved', async () => {
    // Arrange
    const user = setUser();
    let stored = healthCheck();
    mockApi({
      ...healthCheckRoutes({ checks: [stored] }),
      [CHECK_URL]: ({ method }) => {
        if (method !== 'PUT') return { body: { healthCheck: stored } };
        stored = healthCheck({ searchString: 'up', version: 4 });
        return { status: 409, body: errorBody('ChangedSinceOpened', 'It was changed.') };
      },
    });
    renderApp(`${CHECK_PATH}/edit`);

    // Act
    fireEvent.change(await screen.findByRole('spinbutton', { name: /^Failure threshold/ }), {
      target: { value: '2' },
    });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: /^Search string/ })).toHaveValue('up'),
    );
    expect(screen.getByRole('spinbutton', { name: /^Failure threshold/ })).toHaveValue(2);
  });

  it('should say that a health check does not exist', async () => {
    mockApi({
      ...healthCheckRoutes({ checks: [] }),
      [CHECK_URL]: { status: 404, body: errorBody('NoSuchHealthCheck', 'No health check exists') },
    });

    renderApp(`${CHECK_PATH}/edit`);

    expect(await screen.findByText('Health check not found')).toBeInTheDocument();
  });
});

describe('HealthCheckPage', () => {
  it('should show the health checkers with their last answer and their last failure', async () => {
    // Arrange
    const user = setUser();
    const observation = {
      region: 'us-west-2',
      ipAddress: '192.0.2.200',
      checkedAt: '2026-12-29T10:30:00.000Z',
      status: 'Success: HTTP Status Code 200, OK',
    };
    mockApi({
      ...healthCheckRoutes({ checks: [healthCheck()], statuses: [healthStatus()] }),
      [`${CHECK_URL}/checkers`]: {
        body: {
          checkers: {
            current: [observation],
            lastFailure: [{ ...observation, status: 'Failure: Connection timed out' }],
          },
        },
      },
    });

    // Act
    renderApp(`${CHECK_PATH}?tab=checkers`);

    // Assert
    const table = await screen.findByRole('table', { name: 'Health checkers' });
    expect(await within(table).findByText('US West (Oregon)')).toBeInTheDocument();
    expect(within(table).getByText('Success: HTTP Status Code 200, OK')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'View last failed check' }));
    expect(within(table).getByText('Failure: Connection timed out')).toBeInTheDocument();
  });

  it('should not ask for the health checkers of a calculated health check', async () => {
    // Arrange
    const check = calculatedCheck();
    const fetchMock = mockApi(healthCheckRoutes({ checks: [check, healthCheck()] }));

    // Act
    renderApp(`${LIST_PATH}/${check.id}?tab=checkers`);

    // Assert
    expect(
      await screen.findByText(/A calculated health check has no health checkers/),
    ).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'shop' })).toHaveAttribute('href', CHECK_PATH);
    expect(getRequestBodies(fetchMock, 'GET', `${LIST_URL}/${check.id}/checkers`)).toEqual([]);
  });

  it('should list only the alarms on a metric of the health check', async () => {
    // Arrange
    const alarm = {
      name: 'shop-down',
      type: 'MetricAlarm',
      state: 'ALARM',
      namespace: 'AWS/Route53',
      metricName: 'HealthCheckStatus',
      dimensions: [{ name: 'HealthCheckId', value: CHECK_ID }],
    };
    mockApi({
      ...healthCheckRoutes({ checks: [healthCheck()] }),
      '/api/cloudwatch/alarms': {
        body: {
          alarms: [
            alarm,
            {
              ...alarm,
              name: 'other-down',
              dimensions: [{ name: 'HealthCheckId', value: 'other' }],
            },
          ],
        },
      },
    });

    // Act
    renderApp(`${CHECK_PATH}?tab=alarms`);

    // Assert
    expect(await screen.findByRole('link', { name: 'shop-down' })).toBeInTheDocument();
    expect(screen.queryByText('other-down')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Create a CloudWatch alarm' })).toHaveAttribute(
      'href',
      `/cloudwatch/alarms/create?namespace=AWS%2FRoute53&metricName=HealthCheckStatus&dimension.HealthCheckId=${CHECK_ID}`,
    );
  });

  it('should delete only after the word was typed and go back to the list', async () => {
    // Arrange
    const user = setUser();
    const state = { checks: [healthCheck()] };
    const fetchMock = mockApi({
      ...healthCheckRoutes(state),
      [CHECK_URL]: ({ method }) => {
        if (method !== 'DELETE') return { body: { healthCheck: healthCheck() } };
        state.checks = [];
        return { status: 204 };
      },
    });
    renderApp(`${CHECK_PATH}?tab=alarms`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete health check' });
    expect(within(dialog).getByRole('button', { name: 'Delete' })).toBeDisabled();
    await user.type(within(dialog).getByRole('textbox'), 'confirm');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Health check shop was deleted.')).toBeInTheDocument();
    expect(await screen.findByText('No health checks')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', CHECK_URL)).toHaveLength(1);
  });

  it('should keep the dialog open with the reason when a switch is refused', async () => {
    // Arrange
    const user = setUser();
    mockApi({
      ...healthCheckRoutes({ checks: [healthCheck({ isInverted: true })] }),
      [`${CHECK_URL}/switches`]: { status: 400, body: errorBody('InvalidInput', 'Not now.') },
    });
    renderApp(`${CHECK_PATH}?tab=alarms`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Stop inverting' }));
    const dialog = await screen.findByRole('dialog', { name: /^Stop inverting/ });
    await user.click(within(dialog).getByRole('button', { name: 'Stop inverting' }));

    // Assert
    expect(await within(dialog).findByText(/Not now\./)).toBeInTheDocument();
  });
});

describe('health check sources', () => {
  it('should say before the deletion that a source in use stays', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...healthCheckRoutes({ checks: [] }),
      [SOURCES_URL]: { body: { healthCheckSources: [healthCheckSource()] } },
    });
    renderApp(`${LIST_PATH}?tab=sources`);

    // Act
    await user.click(await screen.findByRole('radio'));
    await user.click(screen.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByRole('dialog')).toHaveTextContent(
      "Route 53 doesn't delete a source that a health check uses.",
    );
  });

  it('should follow a source until it is available', async () => {
    // Arrange
    let reads = 0;
    mockApi({
      ...healthCheckRoutes({ checks: [] }),
      [SOURCES_URL]: () => {
        reads += 1;
        const status = reads === 1 ? 'CREATE_IN_PROGRESS' : 'CREATE_COMPLETED';
        return { body: { healthCheckSources: [healthCheckSource({ status })] } };
      },
    });

    // Act
    renderApp(`${LIST_PATH}?tab=sources`);

    // Assert
    expect(await screen.findByText('Creating')).toBeInTheDocument();
    expect(await screen.findByText('Available', {}, { timeout: 6_000 })).toBeInTheDocument();
  }, 10_000);

  it('should create a source from two subnets of one VPC', async () => {
    // Arrange
    const user = setUser();
    const subnet = {
      vpcId: 'vpc-1',
      name: null,
      availabilityZone: 'us-east-1a',
      cidrBlock: '10.0.0.0/24',
      state: 'available',
    };
    const created = healthCheckSource();
    const sources: HealthCheckSource[] = [];
    const fetchMock = mockApi({
      ...healthCheckRoutes({ checks: [] }),
      [SOURCES_URL]: ({ method }) => {
        if (method === 'GET') return { body: { healthCheckSources: [...sources] } };
        sources.push(created);
        return { status: 201, body: { healthCheckSource: created } };
      },
      '/api/ec2/network/vpcs': {
        body: {
          vpcs: [{ vpcId: 'vpc-1', name: 'main', cidrBlock: '10.0.0.0/16', isDefault: false }],
        },
      },
      '/api/ec2/network/subnets': {
        body: {
          subnets: [
            { ...subnet, subnetId: 'subnet-a', availabilityZoneId: 'use1-az1' },
            { ...subnet, subnetId: 'subnet-b', availabilityZoneId: 'use1-az2' },
            { ...subnet, subnetId: 'subnet-x', availabilityZoneId: 'use1-az1', vpcId: 'vpc-2' },
          ],
        },
      },
      '/api/ec2/network/security-groups?vpcId=vpc-1': {
        body: {
          securityGroups: [
            { groupId: 'sg-1', groupName: 'open', description: 'Open', vpcId: 'vpc-1' },
          ],
        },
      },
    });
    renderApp(`${LIST_PATH}?tab=sources`);

    // Act
    const [openButton] = await screen.findAllByRole('button', {
      name: 'Create health check source',
    });
    await user.click(openButton as HTMLElement);
    const dialog = await screen.findByRole('dialog', { name: 'Create health check source' });
    await user.click(within(dialog).getByRole('button', { name: /^VPC/ }));
    await user.click(await screen.findByRole('option', { name: /vpc-1/ }));
    await user.click(within(dialog).getByRole('button', { name: /^Subnets/ }));
    expect(screen.queryByRole('option', { name: /subnet-x/ })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: /subnet-a/ }));
    await user.click(await screen.findByRole('option', { name: /subnet-b/ }));
    await user.click(within(dialog).getByRole('button', { name: /^Security groups/ }));
    await user.click(await screen.findByRole('option', { name: /sg-1/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Create health check source' }));

    // Assert
    expect(await screen.findByText(/The health check source is being created/)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByRole('row', { name: /source-1/ })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', SOURCES_URL)).toEqual([
      {
        name: null,
        vpcId: 'vpc-1',
        subnets: [
          { subnetId: 'subnet-a', availabilityZoneId: 'use1-az1', securityGroupIds: ['sg-1'] },
          { subnetId: 'subnet-b', availabilityZoneId: 'use1-az2', securityGroupIds: ['sg-1'] },
        ],
      },
    ]);
  });
});
