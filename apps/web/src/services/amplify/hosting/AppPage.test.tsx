import { screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../test/test-utils';
import { dismissAmplifyToast, resetNavbarState } from '../ui';
import { APP_ID, APP_PATH, appPath, appRoutes, makeBranch } from './hosting-test-fixtures';

type ApiRoutes = Parameters<typeof mockApi>[0];

const APP_RESPONSE_DELAY_MS = 50;

/** Every page's own data, so that each page can leave its loading state. */
const PAGE_ROUTES: ApiRoutes = {
  [appPath('/access')]: {
    body: {
      accessControl: {
        allBranches: false,
        appHasCredentials: false,
        branches: [{ branchName: 'dev', restricted: false, hasCredentials: false }],
      },
    },
  },
  [appPath('/notifications')]: {
    body: { notifications: [{ branch: null, email: 'team@example.com', status: 'Confirmed' }] },
  },
  [appPath('/domains')]: { body: { domains: [] } },
  [appPath('/custom-headers')]: {
    body: { customHeaders: 'customHeaders: []\n', isReadable: true },
  },
  [appPath('/firewall')]: {
    body: {
      firewall: {
        webAcl: null,
        wafStatus: null,
        statusReason: null,
        settings: {
          amplifyRecommended: false,
          restrictDefaultDomain: false,
          ipProtection: null,
          countryProtection: null,
        },
        rules: [],
      },
    },
  },
  [`POST ${appPath('/access-logs')}`]: {
    body: {
      accessLogs: [
        {
          date: '2026-12-09',
          time: '10:00:00',
          hostHeader: 'main.example.com',
          status: '200',
          userAgent: 'curl/8.0',
        },
      ],
      csv: '',
    },
  },
  [appPath('/alarms')]: {
    body: {
      alarms: [
        {
          alarmName: 'lc-amp-requests',
          alarmArn: 'arn:aws:cloudwatch:us-east-1:000000000000:alarm:lc-amp-requests',
          state: 'OK',
          stateUpdatedTimestamp: null,
          metricName: 'Requests',
          statistic: 'Sum',
          comparisonOperator: 'GreaterThanOrEqualToThreshold',
          threshold: 1,
          evaluationPeriods: 1,
          period: 60,
          alarmActions: [],
        },
      ],
    },
  },
  [appPath('/metrics')]: { body: { metrics: [] } },
  '/api/iam/roles': {
    body: {
      roles: [{ roleName: 'lc-amp-role', arn: 'arn:aws:iam::000000000000:role/lc-amp-role' }],
    },
  },
};

/**
 * Answers the app last: the page's other queries settle first, so a page that reads them in a
 * closure the frame calls later would keep its stale loading state.
 */
function mockApiWithSlowApp(routes: ApiRoutes): void {
  const fetchMock = mockApi(routes);
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input).replace(/\?.*$/, '');
    if (path === APP_PATH) {
      await new Promise((resolve) => setTimeout(resolve, APP_RESPONSE_DELAY_MS));
    }
    return fetchMock(path, init);
  });
}

interface PageCase {
  page: string;
  path: string;
  /** Shows only once the page's own data is in. */
  ready: () => Promise<unknown>;
}

const PAGES: PageCase[] = [
  {
    page: 'Access control',
    path: 'access',
    ready: () => screen.findByText('Publicly viewable'),
  },
  {
    page: 'Manage access control',
    path: 'access/edit',
    ready: () => screen.findByRole('group', { name: 'dev' }),
  },
  {
    page: 'Build notifications',
    path: 'notifications',
    ready: () => screen.findByText('team@example.com'),
  },
  {
    page: 'Manage notifications',
    path: 'notifications/edit',
    ready: () => screen.findByDisplayValue('team@example.com'),
  },
  {
    page: 'Custom domains',
    path: 'domains',
    ready: () => screen.findByText(`http://main.${APP_ID}.localhost:8787/`),
  },
  {
    page: 'Add domain',
    path: 'domains/add',
    ready: () => screen.findByRole('button', { name: 'Check domain availability' }),
  },
  {
    page: 'Custom headers and cache',
    path: 'headers',
    ready: () => screen.findByRole('textbox', { name: 'customHttp.yml' }),
  },
  {
    page: 'Rewrites and redirects',
    path: 'redirects',
    ready: () => screen.findByText('No rewrites or redirects'),
  },
  {
    page: 'Manage rewrites and redirects',
    path: 'redirects/edit',
    ready: () => screen.findByRole('textbox', { name: 'Rewrites and redirects JSON' }),
  },
  {
    page: 'Firewall',
    path: 'firewall',
    ready: () => screen.findByRole('button', { name: 'Add firewall' }),
  },
  {
    page: 'Add firewall',
    path: 'firewall/add',
    ready: () => screen.findByRole('switch', { name: 'Enable IP address protection' }),
  },
  {
    page: 'Access logs',
    path: 'access-logs',
    ready: () => screen.findByText('curl/8.0'),
  },
  {
    page: 'Alarms',
    path: 'alarms',
    ready: () => screen.findByText('lc-amp-requests'),
  },
  {
    page: 'Metrics',
    path: 'metrics',
    ready: () => screen.findByRole('region', { name: 'Requests (sum)' }),
  },
  {
    page: 'General settings',
    path: 'general',
    ready: () => screen.findByRole('link', { name: new RegExp(`main\\.${APP_ID}\\.localhost`) }),
  },
  {
    page: 'Edit general settings',
    path: 'general/edit',
    ready: () => screen.findByLabelText('App name'),
  },
  {
    page: 'Edit service role',
    path: 'general/service-role',
    ready: () => screen.findByRole('option', { name: 'lc-amp-role' }),
  },
  {
    page: 'Repository settings',
    path: 'general/repository',
    ready: () => screen.findByText('This app was deployed without Git and has no repository.'),
  },
  {
    page: 'Branch settings',
    path: 'repository',
    ready: async () => (await screen.findAllByRole('cell', { name: 'dev' }))[0],
  },
];

describe('AppPage', () => {
  afterEach(() => {
    resetNavbarState();
    dismissAmplifyToast();
  });

  describe('when the app answers after the page data', () => {
    it.each(PAGES)('should leave the loading state on $page', async ({ path, ready }) => {
      // Arrange
      mockApiWithSlowApp({
        ...appRoutes({}, [
          makeBranch({ branchName: 'main', stage: 'PRODUCTION' }),
          makeBranch({ branchName: 'dev' }),
        ]),
        ...PAGE_ROUTES,
      });

      // Act
      renderApp(`/amplify/apps/${APP_ID}/${path}`);

      // Assert
      expect(await ready()).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByText(/^Loading /)).not.toBeInTheDocument());
    });
  });

  describe('when the app does not exist', () => {
    it.each(PAGES)('should show App not found on $page', async ({ path }) => {
      // Arrange
      mockApi({
        ...PAGE_ROUTES,
        [APP_PATH]: { status: 404, body: errorBody('NotFoundException', 'App not found') },
        [appPath('/branches')]: { body: { branches: [] } },
      });

      // Act
      renderApp(`/amplify/apps/${APP_ID}/${path}`);

      // Assert
      expect(await screen.findByText('App not found')).toBeInTheDocument();
      expect(screen.getByText(`The app ${APP_ID} does not exist in this Region.`)).toBeVisible();
      expect(screen.queryByText('Failed to load the app')).not.toBeInTheDocument();
    });
  });
});
