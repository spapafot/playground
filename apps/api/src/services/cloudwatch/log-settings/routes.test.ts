import type { Hono } from 'hono';
import { describe, expect, it, vi } from 'vitest';
import type { AnomalyDetectorsService } from './anomaly-detectors-service.js';
import { createAnomalyRoutes } from './anomaly-routes.js';
import { createContributorInsightsRoutes } from './contributor-insights-routes.js';
import type { ContributorInsightsService } from './contributor-insights-service.js';
import { createMetricFilterRoutes } from './metric-filter-routes.js';
import type { MetricFiltersService } from './metric-filters-service.js';
import { createPolicyRoutes, type PolicyServices } from './policy-routes.js';
import { createSubscriptionFilterRoutes } from './subscription-filter-routes.js';
import type { SubscriptionFiltersService } from './subscription-filters-service.js';

const GROUP_PATH = `/log-groups/${encodeURIComponent('/aws/lambda/orders')}`;
const DETECTOR_ARN = 'arn:aws:logs:us-east-1:000000000000:anomaly-detector:abc';

async function call(routes: Hono, path: string, method: string, body?: unknown) {
  const response = await routes.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: text ? (JSON.parse(text) as unknown) : null };
}

describe('log settings routes', () => {
  it('should refuse a metric filter with both dimensions and a default value', async () => {
    const service = { createMetricFilter: vi.fn() };
    const routes = createMetricFilterRoutes(service as unknown as MetricFiltersService);

    const response = await call(routes, `${GROUP_PATH}/metric-filters`, 'POST', {
      name: 'errors',
      filterPattern: 'ERROR',
      metricNamespace: 'Orders',
      metricName: 'Errors',
      metricValue: '1',
      defaultValue: 0,
      dimensions: { Service: '$.service' },
    });

    expect(response.status).toBe(400);
    expect(JSON.stringify(response.body)).toContain('cannot have a default value');
    expect(service.createMetricFilter).not.toHaveBeenCalled();
  });

  it('should take the edited filter name from the path', async () => {
    const service = { updateMetricFilter: vi.fn().mockResolvedValue({ name: 'errors' }) };
    const routes = createMetricFilterRoutes(service as unknown as MetricFiltersService);

    const response = await call(routes, `${GROUP_PATH}/metric-filters/errors`, 'PUT', {
      filterPattern: '',
      metricNamespace: 'Orders',
      metricName: 'Errors',
      metricValue: '1',
    });

    expect(response.status).toBe(200);
    expect(service.updateMetricFilter).toHaveBeenCalledWith(
      '/aws/lambda/orders',
      'errors',
      expect.objectContaining({ metricName: 'Errors' }),
      undefined,
    );
  });

  it.each([
    ['lambda', 'functionArn', 'arn:aws:lambda:us-east-1:000000000000:shipper'],
    ['kinesis', 'streamArn', 'arn:aws:kinesis:us-east-1:000000000000:orders'],
    ['firehose', 'streamArn', 'arn:aws:firehose:us-east-1:000000000000:stream/orders'],
  ])(
    'should refuse a %s ARN of the wrong shape when a filter is edited',
    async (type, key, arn) => {
      // Arrange
      const service = { updateSubscriptionFilter: vi.fn() };
      const routes = createSubscriptionFilterRoutes(
        service as unknown as SubscriptionFiltersService,
      );
      const role = { roleArn: 'arn:aws:iam::000000000000:role/ship' };

      // Act
      const response = await call(routes, `${GROUP_PATH}/subscription-filters/ship`, 'PUT', {
        filterPattern: '',
        destination: { type, [key]: arn, ...(type === 'lambda' ? {} : { role }) },
      });

      // Assert
      expect(response.status).toBe(400);
      expect(service.updateSubscriptionFilter).not.toHaveBeenCalled();
    },
  );

  it('should edit a subscription filter named by the path', async () => {
    // Arrange
    const service = { updateSubscriptionFilter: vi.fn().mockResolvedValue({ name: 'ship' }) };
    const routes = createSubscriptionFilterRoutes(service as unknown as SubscriptionFiltersService);
    const functionArn = 'arn:aws:lambda:us-east-1:000000000000:function:shipper';

    // Act
    const response = await call(routes, `${GROUP_PATH}/subscription-filters/ship`, 'PUT', {
      filterPattern: 'ERROR',
      destination: { type: 'lambda', functionArn },
    });

    // Assert
    expect(response.status).toBe(200);
    expect(service.updateSubscriptionFilter).toHaveBeenCalledWith(
      '/aws/lambda/orders',
      'ship',
      { filterPattern: 'ERROR', destination: { type: 'lambda', functionArn } },
      undefined,
    );
  });

  it('should refuse a subscription destination of the wrong service', async () => {
    const service = { createSubscriptionFilter: vi.fn() };
    const routes = createSubscriptionFilterRoutes(service as unknown as SubscriptionFiltersService);

    const response = await call(routes, `${GROUP_PATH}/subscription-filters`, 'POST', {
      name: 'ship',
      filterPattern: '',
      destination: {
        type: 'lambda',
        functionArn: 'arn:aws:kinesis:us-east-1:000000000000:stream/orders',
      },
    });

    expect(response.status).toBe(400);
    expect(JSON.stringify(response.body)).toContain('Enter the ARN of a Lambda function');
  });

  it('should refuse a data protection policy without identifiers', async () => {
    const routes = createPolicyRoutes({ dataProtection: { putPolicy: vi.fn() } } as never);

    const response = await call(routes, `${GROUP_PATH}/data-protection-policy`, 'PUT', {
      dataIdentifiers: [],
    });

    expect(response.status).toBe(400);
    expect(JSON.stringify(response.body)).toContain('Choose at least one data identifier');
  });

  it('should refuse an index policy that lists a field twice', async () => {
    const services = { fieldIndexes: { putIndexPolicy: vi.fn() } };
    const routes = createPolicyRoutes(services as unknown as PolicyServices);

    const response = await call(routes, `${GROUP_PATH}/index-policy`, 'PUT', {
      fields: ['requestId', 'requestId'],
    });

    expect(response.status).toBe(400);
    expect(services.fieldIndexes.putIndexPolicy).not.toHaveBeenCalled();
  });

  it('should decode the detector ARN of an update', async () => {
    const service = { updateDetector: vi.fn().mockResolvedValue(undefined) };
    const routes = createAnomalyRoutes(service as unknown as AnomalyDetectorsService);

    const response = await call(
      routes,
      `/anomaly-detectors/${encodeURIComponent(DETECTOR_ARN)}`,
      'PUT',
      { enabled: false, evaluationFrequency: 'FIVE_MIN' },
    );

    expect(response.status).toBe(204);
    expect(service.updateDetector).toHaveBeenCalledWith(
      DETECTOR_ARN,
      { enabled: false, evaluationFrequency: 'FIVE_MIN' },
      undefined,
    );
  });

  it('should refuse an anomaly visibility shorter than a week', async () => {
    const routes = createAnomalyRoutes({} as AnomalyDetectorsService);

    const response = await call(routes, '/anomaly-detectors', 'POST', {
      name: 'orders',
      logGroupName: '/aws/lambda/orders',
      evaluationFrequency: 'FIVE_MIN',
      anomalyVisibilityTime: 3,
    });

    expect(response.status).toBe(400);
  });

  it('should ask for the summed field of a Sum rule', async () => {
    const routes = createContributorInsightsRoutes({} as ContributorInsightsService);

    const response = await call(routes, '/contributor-insights-rules', 'POST', {
      name: 'top',
      logGroupNames: ['/aws/lambda/orders'],
      logFormat: 'JSON',
      keys: ['$.user'],
      aggregateOn: 'Sum',
      filters: [],
      enabled: true,
    });

    expect(response.status).toBe(400);
    expect(JSON.stringify(response.body)).toContain('Enter the field to sum');
  });
  it('should edit the rule named by the path with its new settings', async () => {
    // Arrange
    const service = { updateRule: vi.fn().mockResolvedValue({ name: 'top' }) };
    const routes = createContributorInsightsRoutes(
      service as unknown as ContributorInsightsService,
    );
    const settings = {
      logGroupNames: ['/aws/lambda/orders', '/aws/lambda/billing'],
      logFormat: 'JSON',
      keys: ['$.user', '$.level'],
      aggregateOn: 'Count',
      filters: [],
      enabled: false,
    };

    // Act
    const response = await call(routes, '/contributor-insights-rules/top', 'PUT', settings);

    // Assert
    expect(response.status).toBe(200);
    expect(service.updateRule).toHaveBeenCalledWith('top', settings, undefined);
  });

  it('should read one rule and save it with a stored log group pattern', async () => {
    // Arrange
    const service = {
      getRule: vi.fn().mockResolvedValue({ name: 'top' }),
      updateRule: vi.fn().mockResolvedValue({ name: 'top' }),
    };
    const routes = createContributorInsightsRoutes(
      service as unknown as ContributorInsightsService,
    );
    const loaded = {
      logGroupNames: ['API-Gateway-*'],
      logFormat: 'JSON',
      keys: ['$.user'],
      aggregateOn: 'Count',
      filters: [],
      enabled: true,
    };
    const edited = { ...loaded, keys: ['$.level'] };
    const rulePath = '/contributor-insights-rules/top';

    // Act
    const read = await call(routes, rulePath, 'GET');
    const saved = await call(routes, rulePath, 'PUT', { ...edited, loaded });
    const typed = await call(routes, rulePath, 'PUT', {
      ...edited,
      logGroupNames: ['Orders-*'],
      loaded,
    });

    // Assert
    expect(read.body).toEqual({ rule: { name: 'top' } });
    expect(saved.status).toBe(200);
    expect(service.updateRule).toHaveBeenCalledWith('top', edited, loaded);
    expect(typed.status).toBe(400);
  });
});
