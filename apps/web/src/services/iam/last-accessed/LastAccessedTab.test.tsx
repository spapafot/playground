import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../test/test-utils';
import {
  createAwsPolicy,
  createGroupSummary,
  createPolicyDetail,
  createPolicyVersion,
  createRoleDetail,
  iamApiUrls,
} from '../iam-test-data';
import type { LastAccessedReport, ServiceAccess } from './last-accessed-api';

const ROLE_NAME = 'orders-role';
const role = createRoleDetail(ROLE_NAME);
const sqsReadOnly = createAwsPolicy('AmazonSQSReadOnlyAccess');

function lastAccessedUrl(arn: string): string {
  return `/api/iam/last-accessed?arn=${encodeURIComponent(arn)}`;
}

function service(overrides: Partial<ServiceAccess>): ServiceAccess {
  return {
    serviceName: 'Amazon Simple Queue Service',
    namespace: 'sqs',
    lastAuthenticated: null,
    lastAuthenticatedEntity: null,
    lastAuthenticatedRegion: null,
    grantingPolicies: [],
    ...overrides,
  };
}

const REPORT: LastAccessedReport = {
  completedAt: '2026-12-20T07:00:00.000Z',
  services: [
    service({
      grantingPolicies: [{ name: sqsReadOnly.policyName, arn: sqsReadOnly.arn, type: 'MANAGED' }],
    }),
    service({
      serviceName: 'Amazon Simple Notification Service',
      namespace: 'sns',
      lastAuthenticated: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
      grantingPolicies: [{ name: 'publish', arn: null, type: 'INLINE' }],
    }),
  ],
};

function mockRoleApi(extraRoutes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [iamApiUrls.role(ROLE_NAME)]: { body: { role } },
    [`${iamApiUrls.role(ROLE_NAME)}/policies`]: { body: { policies: [] } },
    ...extraRoutes,
  });
}

describe('LastAccessedTab', () => {
  describe('on a role', () => {
    it('should list the allowed services with their policies and last access', async () => {
      // Arrange
      mockRoleApi({ [lastAccessedUrl(role.arn)]: { body: { lastAccessed: REPORT } } });

      // Act
      renderApp(`/iam/roles/${ROLE_NAME}?tab=last-accessed`);

      // Assert
      expect(await screen.findByRole('heading', { name: /Allowed services/ })).toBeVisible();
      const table = screen.getByRole('table');
      const sqsRow = (await within(table).findByText('Amazon Simple Queue Service')).closest('tr');
      expect(
        within(sqsRow as HTMLElement).getByRole('link', { name: sqsReadOnly.policyName }),
      ).toHaveAttribute('href', `/iam/policies/${encodeURIComponent(sqsReadOnly.arn)}`);
      expect(
        within(sqsRow as HTMLElement).getByText('Not accessed in the tracking period'),
      ).toBeVisible();
      const snsRow = within(table).getByText('Amazon Simple Notification Service').closest('tr');
      expect(within(snsRow as HTMLElement).getByText('2 days ago')).toBeVisible();
      expect(within(snsRow as HTMLElement).getByText('publish')).toBeVisible();
    });

    it('should show only the services not accessed when filtered', async () => {
      // Arrange
      const user = userEvent.setup();
      mockRoleApi({ [lastAccessedUrl(role.arn)]: { body: { lastAccessed: REPORT } } });
      renderApp(`/iam/roles/${ROLE_NAME}?tab=last-accessed`);
      await screen.findByText('Amazon Simple Notification Service');

      // Act
      await user.click(screen.getByRole('button', { name: /Filter by last accessed/ }));
      await user.click(screen.getByRole('option', { name: 'Not accessed in the tracking period' }));

      // Assert
      expect(screen.queryByText('Amazon Simple Notification Service')).not.toBeInTheDocument();
      expect(screen.getByText('Amazon Simple Queue Service')).toBeVisible();
    });

    it('should show the error with a Retry button', async () => {
      // Arrange
      mockRoleApi({
        [lastAccessedUrl(role.arn)]: {
          status: 409,
          body: errorBody('CONFLICT', 'The last accessed information is still being generated.'),
        },
      });

      // Act
      renderApp(`/iam/roles/${ROLE_NAME}?tab=last-accessed`);

      // Assert
      expect(
        await screen.findByText('The last accessed information is still being generated.'),
      ).toBeVisible();
      expect(screen.getByRole('button', { name: 'Retry' })).toBeVisible();
    });
  });

  describe('on a user group and a policy', () => {
    it('should name the group tab Access Advisor', async () => {
      // Arrange
      const group = createGroupSummary('readers');
      mockApi({
        [iamApiUrls.group('readers')]: { body: { group } },
        [lastAccessedUrl(group.arn)]: { body: { lastAccessed: REPORT } },
      });

      // Act
      renderApp('/iam/groups/readers?tab=access-advisor');

      // Assert
      expect(await screen.findByRole('tab', { name: 'Access Advisor' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      expect(await screen.findByText('Amazon Simple Queue Service')).toBeVisible();
    });

    it('should leave out the policies column for a policy', async () => {
      // Arrange
      const policyPath = iamApiUrls.policy(sqsReadOnly.arn);
      mockApi({
        [policyPath]: { body: { policy: createPolicyDetail(sqsReadOnly) } },
        [`${policyPath}/versions`]: { body: { versions: [createPolicyVersion('v1', true)] } },
        [lastAccessedUrl(sqsReadOnly.arn)]: { body: { lastAccessed: REPORT } },
      });

      // Act
      renderApp(`/iam/policies/${encodeURIComponent(sqsReadOnly.arn)}?tab=last-accessed`);

      // Assert
      expect(await screen.findByText('Amazon Simple Queue Service')).toBeVisible();
      expect(
        screen.queryByRole('columnheader', { name: /Policies granting permissions/ }),
      ).not.toBeInTheDocument();
    });
  });
});
