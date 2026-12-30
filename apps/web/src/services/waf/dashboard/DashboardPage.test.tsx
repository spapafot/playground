import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import { wafPaths } from '../waf-paths';
import { WEB_ACL_ROUTE, webAclDetail, webAclKey, webAclRoutes } from '../waf-test-data';
import type { SampledRequest, Traffic } from '../waf-types';
import { countRequests, toTotal, withZeros } from './traffic-series';

const TIME = '2026-01-01T10:00:00.000Z';
const points = (value: number) => [{ timestamp: TIME, value }];

const traffic: Traffic = {
  actions: [
    { id: 'allowed', label: 'ALLOW', points: points(1200) },
    { id: 'blocked', label: 'BLOCK', points: points(34) },
    { id: 'captcha', label: 'CAPTCHA', points: [] },
    { id: 'challenge', label: 'CHALLENGE', points: [] },
  ],
  rules: [],
};

const blockedRequest: SampledRequest = {
  metricName: 'block-coffee',
  timestamp: TIME,
  action: 'BLOCK',
  clientIp: '127.0.0.1',
  country: 'US',
  method: 'POST',
  uri: '/checkout?step=2',
  httpVersion: 'HTTP/1.1',
  headers: [{ name: 'x-test', value: 'evil' }],
  labels: ['shop:risky'],
  ruleWithinRuleGroup: null,
  responseCode: 403,
};
const allowedRequest: SampledRequest = {
  ...blockedRequest,
  metricName: 'shop',
  action: 'ALLOW',
  uri: '/',
  labels: [],
};

const NOW = new Date('2026-01-01T10:30:00Z');
const THREE_HOURS_MS = 3 * 60 * 60 * 1000;
const METRICS_ROUTE = `${WEB_ACL_ROUTE}/metrics?startTime=${NOW.getTime() - THREE_HOURS_MS}&endTime=${NOW.getTime()}&period=60`;

function mockDashboard(routes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    ...webAclRoutes,
    [`GET ${METRICS_ROUTE}`]: { body: { traffic } },
    [`GET ${WEB_ACL_ROUTE}/sampled-requests`]: {
      body: { sampledRequests: [blockedRequest, allowedRequest] },
    },
    ...routes,
  });
}

describe('the traffic series', () => {
  it('should add the actions of each point in time up', () => {
    const later = '2026-01-01T10:01:00.000Z';
    const series = [
      { id: 'allowed', label: 'ALLOW', points: [{ timestamp: later, value: 5 }] },
      { id: 'blocked', label: 'BLOCK', points: [...points(1), { timestamp: later, value: 2 }] },
    ];

    expect(toTotal(series).points).toEqual([
      { timestamp: TIME, value: 1 },
      { timestamp: later, value: 7 },
    ]);
    expect(countRequests(series)).toBe(8);
    expect(countRequests(series, 'blocked')).toBe(3);
  });
});

describe('the graph of a series', () => {
  const window = {
    startTime: new Date('2026-01-01T09:58:30Z'),
    endTime: new Date('2026-01-01T10:01:30Z'),
    period: 60,
  };

  it('should show the minutes without a request as zero', () => {
    const series = withZeros({ id: 'blocked', label: 'BLOCK', points: points(3) }, window);

    expect(series.points.map(({ value }) => value)).toEqual([0, 3, 0]);
  });

  it('should stay empty without any request', () => {
    expect(withZeros({ id: 'blocked', label: 'BLOCK', points: [] }, window).points).toEqual([]);
  });
});

describe('the dashboard of a web ACL', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('should add the requests of the last 3 hours up', async () => {
    mockDashboard();
    renderApp(wafPaths.dashboard(webAclKey));

    expect(await screen.findByText('1,234')).toBeInTheDocument();
    expect(screen.getByText('1,200')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'shop' })).toHaveAttribute(
      'href',
      wafPaths.webAcl(webAclKey),
    );
  });

  it('should open the sampled requests from a link and show one with its headers', async () => {
    const user = userEvent.setup();
    mockDashboard();
    renderApp(wafPaths.sampledRequests(webAclKey));

    const table = await screen.findByRole('grid', { name: 'Sampled requests' });
    expect(await within(table).findByText('block-coffee')).toBeInTheDocument();
    await user.type(screen.getByRole('searchbox', { name: 'Search requests' }), 'risky');
    await waitFor(() => expect(within(table).queryByText('ALLOW')).not.toBeInTheDocument());
    await user.click(within(table).getByRole('button', { name: /Show the request POST/ }));

    const dialog = await screen.findByRole('dialog', { name: 'Sampled request' });
    expect(within(dialog).getByText(/x-test: evil/)).toBeInTheDocument();
  });

  it('should say that the web ACL counts nothing when its metrics are off', async () => {
    mockDashboard({
      [`GET ${WEB_ACL_ROUTE}`]: {
        body: {
          webAcl: {
            ...webAclDetail,
            document: {
              ...webAclDetail.document,
              VisibilityConfig: {
                SampledRequestsEnabled: true,
                CloudWatchMetricsEnabled: false,
                MetricName: 'shop',
              },
            },
          },
        },
      },
    });

    renderApp(wafPaths.dashboard(webAclKey));

    expect(await screen.findByText('CloudWatch metrics are turned off')).toBeInTheDocument();
  });
});
