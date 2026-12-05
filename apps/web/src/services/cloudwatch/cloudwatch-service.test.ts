import { describe, expect, it } from 'vitest';

import { findActiveRoute } from '../../shell/active-route';
import { cloudwatchPaths } from './cloudwatch-paths';
import { LAMBDA_GROUP_NAME, LAMBDA_STREAM_NAME } from './logs/logs-test-data';

/** Resolves the route the way the shell does, from the raw, still encoded pathname. */
function findRoute(pathname: string) {
  const activeRoute = findActiveRoute(pathname);
  if (activeRoute?.service.id !== 'cloudwatch') {
    throw new Error(`No CloudWatch route for ${pathname}`);
  }
  return activeRoute;
}

describe('cloudwatchService routes', () => {
  it('should encode a log group name with slashes into one path segment', () => {
    expect(cloudwatchPaths.logGroup(LAMBDA_GROUP_NAME)).toBe(
      '/cloudwatch/log-groups/%2Faws%2Flambda%2Fmy-fn',
    );
  });

  it('should show the decoded group name in the title and breadcrumbs of its page', () => {
    // Arrange
    const { route, params } = findRoute(cloudwatchPaths.logGroup(LAMBDA_GROUP_NAME));

    // Act
    const title = route.pageTitle(params, new URLSearchParams());
    const breadcrumbs = route.breadcrumbs(params, new URLSearchParams());

    // Assert
    expect(title).toBe('/aws/lambda/my-fn | Log Groups');
    expect(breadcrumbs).toEqual([
      { text: 'Log management', href: '/cloudwatch/log-groups' },
      { text: LAMBDA_GROUP_NAME, href: cloudwatchPaths.logGroup(LAMBDA_GROUP_NAME) },
    ]);
  });

  it('should show the decoded stream name on a stream events path', () => {
    // Arrange
    const path = cloudwatchPaths.logStream(LAMBDA_GROUP_NAME, LAMBDA_STREAM_NAME);
    const { route, params } = findRoute(path);

    // Act
    const breadcrumbs = route.breadcrumbs(params, new URLSearchParams());

    // Assert
    expect(route.pageTitle(params, new URLSearchParams())).toBe(
      `${LAMBDA_STREAM_NAME} | ${LAMBDA_GROUP_NAME} | Log Groups`,
    );
    expect(breadcrumbs.at(-1)).toEqual({ text: LAMBDA_STREAM_NAME, href: path });
  });

  it('should end the search page breadcrumbs with "All events"', () => {
    const { route, params } = findRoute(cloudwatchPaths.searchLogGroup(LAMBDA_GROUP_NAME));

    expect(route.breadcrumbs(params, new URLSearchParams()).at(-1)?.text).toBe('All events');
  });

  it('should match Create alarm before the alarm page and decode alarm names', () => {
    // Arrange
    const alarmPath = cloudwatchPaths.alarm('orders/latency high');
    const { route, params } = findRoute(alarmPath);

    // Act
    const breadcrumbs = route.breadcrumbs(params, new URLSearchParams());

    // Assert
    expect(alarmPath).toBe('/cloudwatch/alarms/orders%2Flatency%20high');
    expect(route.pageTitle(params, new URLSearchParams())).toBe('orders/latency high | Alarms');
    expect(breadcrumbs).toEqual([
      { text: 'Alarms', href: '/cloudwatch/alarms' },
      { text: 'orders/latency high', href: alarmPath },
    ]);
    const createRoute = findRoute(cloudwatchPaths.createAlarm).route;
    expect(createRoute.pageTitle({}, new URLSearchParams())).toBe('Create alarm | Alarms');
    expect(createRoute.closesNavigation).toBe(true);
  });

  it('should title the dashboard page with the dashboard name', () => {
    const { route, params } = findRoute(cloudwatchPaths.dashboard('orders'));

    expect(route.pageTitle(params, new URLSearchParams())).toBe('orders | Dashboards');
  });

  it('should match the create page before the log group page', () => {
    expect(
      findRoute(cloudwatchPaths.createLogGroup).route.pageTitle({}, new URLSearchParams()),
    ).toBe('Create log group | Log Groups');
  });
});
