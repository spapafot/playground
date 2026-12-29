import { describe, expect, it } from 'vitest';

import {
  type HealthCheckValues,
  parseEndpoint,
  START_VALUES,
  toCreateHealthCheckInput,
  toHealthCheckEdit,
  toHealthCheckSettings,
  toHealthCheckValues,
  validateHealthCheck,
} from './health-check-form';
import { alarmCheck, calculatedCheck, healthCheck } from './health-check-test-data';

function formValues(change: Partial<HealthCheckValues>): HealthCheckValues {
  return {
    ...START_VALUES,
    resource: 'public',
    endpointBy: 'domain',
    endpoint: 'www.example.com',
    ...change,
  };
}

describe('parseEndpoint', () => {
  it.each([
    ['192.0.2.44:80/path', 'ip', { host: '192.0.2.44', port: 80, path: '/path' }],
    ['192.0.2.44', 'ip', { host: '192.0.2.44', port: null, path: null }],
    ['[2001:db8:1234::1]:80/path', 'ip', { host: '2001:db8:1234::1', port: 80, path: '/path' }],
    ['2001:db8:1234::1', 'ip', { host: '2001:db8:1234::1', port: null, path: null }],
    [
      ' www.example.com:443/images?size=1 ',
      'domain',
      { host: 'www.example.com', port: 443, path: '/images?size=1' },
    ],
    ['localhost/', 'domain', { host: 'localhost', port: null, path: '/' }],
  ] as const)('should read %s', (text, by, expected) => {
    expect(parseEndpoint(text, by)).toEqual(expected);
  });

  it.each([
    ['www.example.com', 'ip'],
    ['300.0.2.44', 'ip'],
    ['[2001:db8::1]', 'domain'],
    ['https://www.example.com', 'domain'],
    ['www.example.com:port', 'domain'],
    ['two words', 'domain'],
    ['', 'domain'],
  ] as const)('should refuse "%s" as %s', (text, by) => {
    expect(parseEndpoint(text, by)).toBeNull();
  });
});

describe('toHealthCheckSettings', () => {
  it.each([
    ['HTTP', 80],
    ['HTTPS', 443],
  ] as const)('should give %s its usual port when the endpoint has none', (protocol, port) => {
    expect(toHealthCheckSettings(formValues({ protocol }))).toMatchObject({
      type: protocol,
      domainName: 'www.example.com',
      port,
      path: null,
    });
  });

  it('should ask for all health checks with their number', () => {
    const values = formValues({ resource: 'calculated', childIds: ['a', 'b', 'c'] });

    expect(toHealthCheckSettings(values)).toMatchObject({
      type: 'CALCULATED',
      healthThreshold: 3,
      domainName: null,
      requestInterval: null,
    });
  });
});

describe('toCreateHealthCheckInput', () => {
  it('should not send what was set before another resource was chosen', () => {
    // Arrange
    const values = formValues({
      resource: 'alarm',
      alarmName: 'errors',
      isInverted: true,
      isDisabled: true,
      matchesString: true,
      searchString: 'ready',
    });

    // Act
    const { settings } = toCreateHealthCheckInput(values);

    // Assert
    expect(settings).toMatchObject({
      type: 'CLOUDWATCH_METRIC',
      isInverted: false,
      isDisabled: false,
      searchString: null,
    });
  });

  it('should send the name as a tag', () => {
    const values = formValues({ name: 'shop', tags: [{ key: 'team', value: 'web' }] });

    expect(toCreateHealthCheckInput(values).tags).toEqual({ Name: 'shop', team: 'web' });
  });
});

describe('toHealthCheckEdit', () => {
  it.each([
    ['an endpoint', healthCheck()],
    ['an endpoint without a path', healthCheck({ path: null, searchString: null, type: 'HTTPS' })],
    ['an IPv6 endpoint', healthCheck({ ipAddress: '2001:db8::1', domainName: 'example.com' })],
    [
      'a TCP endpoint with a host name, which the form does not show',
      healthCheck({ type: 'TCP', ipAddress: '203.0.113.1', searchString: null, path: null }),
    ],
    ['a name of another tool', healthCheck({ name: ' my check! ' })],
    ['a calculated health check', calculatedCheck()],
    ['a threshold above the number of health checks', calculatedCheck({ healthThreshold: 9 })],
    ['an alarm of another Region', alarmCheck({ alarm: { name: 'errors', region: 'eu-west-1' } })],
    ['an alarm without a status for missing data', alarmCheck({ insufficientDataStatus: null })],
  ])('should keep every setting of %s when only the switch changes', (_case, stored) => {
    // Arrange
    const opened = toHealthCheckValues(stored);

    // Act
    const { edited, loaded } = toHealthCheckEdit(stored, opened, { ...opened, isInverted: true });

    // Assert
    expect(edited).toEqual({ ...loaded, settings: { ...loaded.settings, isInverted: true } });
    expect({ ...stored, ...loaded.settings, name: loaded.name }).toEqual(stored);
  });

  it('should raise the threshold with the health checks when all have to be healthy', () => {
    // Arrange
    const stored = calculatedCheck({ healthThreshold: 2 });
    const opened = toHealthCheckValues(stored);

    // Act
    const { edited } = toHealthCheckEdit(stored, opened, {
      ...opened,
      childIds: [...opened.childIds, 'third'],
    });

    // Assert
    expect(edited.settings.healthThreshold).toBe(3);
  });
});

describe('validateHealthCheck', () => {
  it.each([
    ['a TCP check without a port', { protocol: 'TCP' }, 'endpoint'],
    ['a TCP check with a path', { protocol: 'TCP', endpoint: 'example.com:22/a' }, 'endpoint'],
    ['a port above 65535', { endpoint: 'example.com:70000' }, 'endpoint'],
    ['a threshold of 0', { failureThreshold: '0' }, 'failureThreshold'],
    ['two Regions', { regions: ['us-east-1', 'us-west-1'] }, 'regions'],
    ['string matching without a string', { matchesString: true }, 'searchString'],
    ['a private endpoint without a source', { resource: 'private' }, 'sourceId'],
    ['no health checks to monitor', { resource: 'calculated' }, 'childIds'],
    ['no alarm', { resource: 'alarm' }, 'alarmName'],
    ['no resource', { resource: null }, 'resource'],
    ['a name with a blank', { name: 'my check' }, 'name'],
  ] as const)('should refuse %s', (_case, change, field) => {
    const values = formValues(change as Partial<HealthCheckValues>);

    expect(Object.keys(validateHealthCheck(values))).toEqual([field]);
  });

  it('should let a stored name stay that the form would refuse', () => {
    const opened = toHealthCheckValues(healthCheck({ name: 'my check' }));

    expect(validateHealthCheck({ ...opened, isInverted: true }, opened)).toEqual({});
  });
});
