import { describe, expect, it } from 'vitest';

import { findActiveRoute } from '../../shell/active-route';
import { iamPaths } from './iam-paths';

const BASIC_EXECUTION_ARN = 'arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole';

/** Resolves the route the way the shell does, from the raw, still encoded pathname. */
function findRoute(pathname: string) {
  const activeRoute = findActiveRoute(pathname);
  if (activeRoute?.service.id !== 'iam') throw new Error(`No IAM route for ${pathname}`);
  return activeRoute;
}

function titleOf(pathname: string): string {
  const { route, params } = findRoute(pathname);
  return route.pageTitle(params, new URLSearchParams());
}

describe('iamService routes', () => {
  it('should name a policy by the last segment of its encoded ARN', () => {
    // Arrange
    const { route, params } = findRoute(iamPaths.policy(BASIC_EXECUTION_ARN));

    // Act
    const breadcrumbs = route.breadcrumbs(params, new URLSearchParams());

    // Assert
    expect(titleOf(iamPaths.policy(BASIC_EXECUTION_ARN))).toBe('AWSLambdaBasicExecutionRole');
    expect(breadcrumbs).toEqual([
      { text: 'Policies', href: '/iam/policies' },
      { text: 'AWSLambdaBasicExecutionRole', href: iamPaths.policy(BASIC_EXECUTION_ARN) },
    ]);
  });

  it('should decode role names with special characters in titles and breadcrumbs', () => {
    // Arrange
    const roleName = 'deploy+ci@team';
    const { route, params } = findRoute(iamPaths.editTrustPolicy(roleName));

    // Act
    const breadcrumbs = route.breadcrumbs(params, new URLSearchParams());

    // Assert
    expect(breadcrumbs.map((crumb) => crumb.text)).toEqual([
      'Roles',
      roleName,
      'Edit trust policy',
    ]);
    expect(titleOf(iamPaths.role(roleName))).toBe(roleName);
  });

  it('should match the create pages before the name pages', () => {
    expect(titleOf(iamPaths.createRole)).toBe('Create role');
    expect(titleOf(iamPaths.createPolicy)).toBe('Create policy');
    expect(titleOf(iamPaths.createUser)).toBe('Create user');
    expect(titleOf(iamPaths.createGroup)).toBe('Create user group');
  });

  it('should keep the list pages titled like the console', () => {
    expect(titleOf(iamPaths.users)).toBe('IAM users');
    expect(titleOf(iamPaths.groups)).toBe('IAM user groups');
    expect(titleOf(iamPaths.createAccessKey('developer'))).toBe('Create access key');
  });
});
