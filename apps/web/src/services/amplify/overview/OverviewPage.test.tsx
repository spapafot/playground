import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { makeApp, makeBranch, makeJob } from '../deployments/test-fixtures';
import { dismissAmplifyToast, resetNavbarState } from '../ui';

const APP_PATH = '/api/amplify/apps/d1abc';
const BRANCHES_PATH = '/api/amplify/apps/d1abc/branches';
const JOBS_PATH = '/api/amplify/apps/d1abc/branches/staging/jobs';
const DOMAINS_PATH = '/api/amplify/apps/d1abc/domains';
const SOURCE_PATH = '/api/amplify/apps/d1abc/branches/staging/deployments/source';
const UNFINISHED_MESSAGE =
  'The last job(deployment) 2 was not finished, please wait until it finish or use StopJob ' +
  'operation to cancel it before creating a new deployment.';

function overviewRoutes() {
  return {
    [APP_PATH]: { body: { app: makeApp() } },
    [BRANCHES_PATH]: { body: { branches: [makeBranch()] } },
    [JOBS_PATH]: { body: { jobs: [makeJob()] } },
    [DOMAINS_PATH]: { body: { domains: [] } },
  };
}

async function openOverview() {
  renderApp('/amplify/apps/d1abc/overview');
  return screen.findByRole('group', { name: 'View branch' });
}

describe('OverviewPage', () => {
  afterEach(() => {
    resetNavbarState();
    dismissAmplifyToast();
  });

  it('should show the app, its ID and the branch card with its latest deployment', async () => {
    // Arrange
    mockApi(overviewRoutes());

    // Act
    const card = await openOverview();

    // Assert
    expect(screen.getByRole('heading', { level: 1, name: 'my-site' })).toBeInTheDocument();
    expect(screen.getByText('d1abc')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Visit deployed URL/ })).toHaveAttribute(
      'href',
      'http://staging.d1abc.localhost:8787/',
    );
    expect(await within(card).findByText('Deployed')).toBeInTheDocument();
    expect(within(card).getByText('Production branch')).toBeInTheDocument();
    expect(
      within(card).getByRole('link', { name: /staging\.d1abc\.localhost/ }),
    ).toBeInTheDocument();
    expect(screen.getByText('0 of 3 steps complete')).toBeInTheDocument();
  });

  it('should count the domain, the firewall and a second branch in "Get to production"', async () => {
    // Arrange
    mockApi({
      ...overviewRoutes(),
      [APP_PATH]: {
        body: {
          app: makeApp({
            wafConfiguration: { webAclArn: 'arn:acl', wafStatus: null, statusReason: null },
          }),
        },
      },
      [BRANCHES_PATH]: {
        body: { branches: [makeBranch(), makeBranch({ branchName: 'dev', siteUrl: null })] },
      },
      '/api/amplify/apps/d1abc/branches/dev/jobs': { body: { jobs: [] } },
      [DOMAINS_PATH]: { body: { domains: [{ domainName: 'example.com' }] } },
    });

    // Act
    renderApp('/amplify/apps/d1abc/overview');

    // Assert
    expect(await screen.findByText('3 of 3 steps complete')).toBeInTheDocument();
  });

  it('should count no domain when the domain list fails', async () => {
    // Arrange
    mockApi({
      ...overviewRoutes(),
      [DOMAINS_PATH]: { status: 501, body: errorBody('UNSUPPORTED', 'Not implemented') },
    });

    // Act
    await openOverview();

    // Assert
    expect(screen.getByText('0 of 3 steps complete')).toBeInTheDocument();
  });

  it('should hide "Visit deployed URL" when the branch has no site URL', async () => {
    // Arrange
    mockApi({
      ...overviewRoutes(),
      [BRANCHES_PATH]: { body: { branches: [makeBranch({ siteUrl: null })] } },
    });

    // Act
    const card = await openOverview();

    // Assert
    expect(within(card).queryByRole('link', { name: /localhost/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Visit deployed URL/ })).not.toBeInTheDocument();
  });

  it('should say the app does not exist when the API answers 404', async () => {
    // Arrange
    mockApi({
      [APP_PATH]: { status: 404, body: errorBody('NotFoundException', 'App d1abc not found.') },
    });

    // Act
    renderApp('/amplify/apps/d1abc/overview');

    // Assert
    expect(await screen.findByText('App not found')).toBeInTheDocument();
    expect(screen.getByText('The app d1abc does not exist in this Region.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View all apps' })).toHaveAttribute(
      'href',
      '/amplify/apps',
    );
  });

  it('should add a branch from the Add branch dialog', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...overviewRoutes(),
      [`POST ${BRANCHES_PATH}`]: {
        status: 201,
        body: { branch: makeBranch({ branchName: 'dev' }) },
      },
    });
    const user = userEvent.setup();
    await openOverview();

    // Act
    await user.click(screen.getByRole('button', { name: 'Add branch' }));
    const dialog = screen.getByRole('dialog', { name: 'Add branch' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Branch name' }), 'dev');
    await user.click(within(dialog).getByRole('button', { name: 'Add branch' }));

    // Assert
    expect(await screen.findByText('Successfully added dev.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', BRANCHES_PATH)).toEqual([{ branchName: 'dev' }]);
    expect(screen.queryByRole('dialog', { name: 'Add branch' })).not.toBeInTheDocument();
  });

  it('should deploy updates from a URL and open the branch deployments', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...overviewRoutes(),
      [`POST ${SOURCE_PATH}`]: { status: 201, body: { job: makeJob({ jobId: '2' }) } },
      '/api/amplify/apps/d1abc/branches/staging': { body: { branch: makeBranch() } },
    });
    const user = userEvent.setup();
    const card = await openOverview();

    // Act
    await user.click(within(card).getByRole('button', { name: 'Deploy updates' }));
    const dialog = screen.getByRole('dialog', { name: 'Deploy updates' });
    expect(within(dialog).getByText('Deploy a new build output to staging.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('radio', { name: 'Any URL' }));
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Resource URL' }),
      'https://example.com/site.zip',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Save and deploy' }));

    // Assert
    expect(await screen.findByText('staging: Deployments')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', SOURCE_PATH)).toEqual([
      { sourceUrl: 'https://example.com/site.zip', sourceUrlType: 'ZIP' },
    ]);
  });

  it('should offer to stop the unfinished deployment after a refused deploy', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...overviewRoutes(),
      [`POST ${SOURCE_PATH}`]: {
        status: 409,
        body: errorBody('BadRequestException', UNFINISHED_MESSAGE),
      },
      [`GET ${JOBS_PATH}`]: {
        body: { jobs: [makeJob({ jobId: '2', status: 'PENDING', startTime: null }), makeJob()] },
      },
      [`POST ${JOBS_PATH}/2/stop`]: { body: { job: makeJob({ jobId: '2', status: 'CANCELLED' }) } },
    });
    const user = userEvent.setup();
    const card = await openOverview();
    await user.click(within(card).getByRole('button', { name: 'Deploy updates' }));
    const dialog = screen.getByRole('dialog', { name: 'Deploy updates' });
    await user.click(within(dialog).getByRole('radio', { name: 'Any URL' }));
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Resource URL' }),
      'https://example.com/site.zip',
    );

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save and deploy' }));
    await user.click(
      await within(dialog).findByRole('button', { name: 'Stop unfinished deployments' }),
    );

    // Assert
    expect(await within(dialog).findByText(/Stopped deployment 2\./)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${JOBS_PATH}/2/stop`)).toHaveLength(1);
    expect(getRequestBodies(fetchMock, 'POST', `${JOBS_PATH}/1/stop`)).toHaveLength(0);
  });

  it('should not offer Deploy updates on an app connected to a repository', async () => {
    // Arrange
    mockApi({
      ...overviewRoutes(),
      [APP_PATH]: { body: { app: makeApp({ repository: 'https://github.com/owner/site' }) } },
    });

    // Act
    const card = await openOverview();

    // Assert
    expect(within(card).queryByRole('button', { name: 'Deploy updates' })).not.toBeInTheDocument();
  });
});
