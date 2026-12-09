import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { dismissAmplifyToast, resetNavbarState } from '../ui';
import { makeApp, makeBranch, makeJob, makeJobDetail } from './test-fixtures';

const BRANCH_PATH = '/api/amplify/apps/d1abc/branches/staging';
const JOBS_PATH = `${BRANCH_PATH}/jobs`;
const PAGE_PATH = '/amplify/apps/d1abc/branches/staging/deployments';
const DEPLOY_LINES = ['DEPLOY job 2', 'publishing 1 file(s)', 'DEPLOY SUCCEED'];

function deploymentRoutes() {
  return {
    '/api/amplify/apps/d1abc': { body: { app: makeApp() } },
    [BRANCH_PATH]: { body: { branch: makeBranch() } },
    [JOBS_PATH]: {
      body: {
        jobs: [
          makeJob({ jobId: '2', status: 'FAILED' }),
          makeJob({ jobId: '1', commitMessage: 'First upload' }),
        ],
      },
    },
    [`${JOBS_PATH}/2`]: {
      body: {
        job: makeJobDetail({
          jobId: '2',
          status: 'FAILED',
          steps: [
            {
              stepName: 'DEPLOY',
              status: 'FAILED',
              startTime: '2026-12-09T10:00:00.000Z',
              endTime: '2026-12-09T10:00:02.000Z',
              statusReason: 'The zip carries no index.html at its root.',
              hasLog: true,
              hasArtifacts: false,
            },
          ],
        }),
      },
    },
    [`${JOBS_PATH}/2/log`]: {
      body: { steps: [{ stepName: 'DEPLOY', status: 'FAILED', lines: DEPLOY_LINES }] },
    },
    [`${JOBS_PATH}/1`]: { body: { job: makeJobDetail({ jobId: '1' }) } },
    [`${JOBS_PATH}/1/log`]: {
      body: { steps: [{ stepName: 'DEPLOY', status: 'SUCCEED', lines: ['DEPLOY job 1'] }] },
    },
  };
}

async function openDeployments() {
  renderApp(PAGE_PATH);
  return screen.findByTestId('deployment-title');
}

describe('DeploymentsPage', () => {
  afterEach(() => {
    resetNavbarState();
    dismissAmplifyToast();
  });

  it('should show the newest deployment with its fields, failure and log', async () => {
    // Arrange
    mockApi(deploymentRoutes());

    // Act
    const title = await openDeployments();

    // Assert
    expect(title).toHaveTextContent('Deployment 2');
    expect(screen.getByText('staging: Deployments')).toBeInTheDocument();
    expect(screen.getByTestId('deployment-status')).toHaveTextContent('Failed');
    expect(screen.getAllByText('2 seconds').length).toBeGreaterThan(0);
    expect(screen.getByText('my-site:staging')).toBeInTheDocument();
    expect(
      await screen.findByText('The zip carries no index.html at its root.'),
    ).toBeInTheDocument();
    expect(await screen.findByText('publishing 1 file(s)')).toBeInTheDocument();
    expect(screen.getByText('Deploy')).toBeInTheDocument();
  });

  it('should list the history and show the deployment chosen in the table', async () => {
    // Arrange
    mockApi(deploymentRoutes());
    const user = userEvent.setup();
    await openDeployments();
    const table = screen.getByRole('table', { name: 'Deployment history' });
    expect(screen.getByLabelText('Deployments count 2')).toHaveTextContent('2');
    expect(within(table).getByRole('radio', { name: 'Select deployment 2' })).toBeChecked();

    // Act
    await user.click(within(table).getByRole('radio', { name: 'Select deployment 1' }));

    // Assert
    expect(screen.getByTestId('deployment-title')).toHaveTextContent('Deployment 1');
    expect(within(table).getByText('First upload')).toBeInTheDocument();
    expect(await screen.findByText('DEPLOY job 1')).toBeInTheDocument();
  });

  it('should filter the history with the search field', async () => {
    // Arrange
    mockApi(deploymentRoutes());
    const user = userEvent.setup();
    await openDeployments();

    // Act
    await user.type(screen.getByPlaceholderText('Search...'), 'first');

    // Assert
    const table = screen.getByRole('table', { name: 'Deployment history' });
    expect(within(table).queryByText('Deployment 2')).not.toBeInTheDocument();
    expect(within(table).getByText('Deployment 1')).toBeInTheDocument();
  });

  it('should say Download artifacts is unsupported when the emulator answers 501', async () => {
    // Arrange
    mockApi({
      ...deploymentRoutes(),
      [`${JOBS_PATH}/2/artifacts`]: {
        status: 501,
        body: errorBody('UNSUPPORTED', 'ListArtifacts is not implemented.'),
      },
    });
    const user = userEvent.setup();
    await openDeployments();

    // Act
    await user.click(screen.getByRole('button', { name: 'Download' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Download artifacts' }));

    // Assert
    expect(
      await screen.findByText(
        'Download artifacts is not supported by the emulator (ListArtifacts).',
      ),
    ).toBeInTheDocument();
  });

  it('should download the log as <app id>-<branch>-<job id>.txt', async () => {
    // Arrange
    mockApi(deploymentRoutes());
    const createObjectUrl = vi.fn(() => 'blob:log');
    // jsdom has no object URLs; a subclass keeps the real URL global untouched
    class TestUrl extends URL {
      static createObjectURL = createObjectUrl;
      static revokeObjectURL = vi.fn();
    }
    vi.stubGlobal('URL', TestUrl);
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const user = userEvent.setup();
    await openDeployments();
    await screen.findByText('publishing 1 file(s)');

    // Act
    await user.click(screen.getByRole('button', { name: 'Download' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Download logs' }));

    // Assert
    expect(clickSpy).toHaveBeenCalledTimes(1);
    const anchor = clickSpy.mock.contexts[0] as HTMLAnchorElement;
    expect(anchor.download).toBe('d1abc-staging-2.txt');
    expect(createObjectUrl).toHaveBeenCalledTimes(1);
    clickSpy.mockRestore();
  });

  it('should stop an unfinished deployment', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...deploymentRoutes(),
      [JOBS_PATH]: {
        body: { jobs: [makeJob({ jobId: '3', status: 'PENDING', startTime: null })] },
      },
      [`${JOBS_PATH}/3`]: {
        body: { job: makeJobDetail({ jobId: '3', status: 'PENDING', steps: [] }) },
      },
      [`${JOBS_PATH}/3/log`]: { body: { steps: [] } },
      [`POST ${JOBS_PATH}/3/stop`]: { body: { job: makeJob({ jobId: '3', status: 'CANCELLED' }) } },
    });
    const user = userEvent.setup();
    await openDeployments();
    expect(screen.getByTestId('deployment-status')).toHaveTextContent('Deploying');

    // Act
    await user.click(screen.getByRole('button', { name: 'Stop deployment' }));

    // Assert
    expect(getRequestBodies(fetchMock, 'POST', `${JOBS_PATH}/3/stop`)).toHaveLength(1);
  });

  it('should say when the branch has no deployment yet', async () => {
    // Arrange
    mockApi({ ...deploymentRoutes(), [JOBS_PATH]: { body: { jobs: [] } } });

    // Act
    renderApp(PAGE_PATH);

    // Assert
    expect(await screen.findByText('No deployments yet.')).toBeInTheDocument();
    expect(screen.getByText('No deployments')).toBeInTheDocument();
  });

  it('should say the branch does not exist when the API answers 404', async () => {
    // Arrange
    mockApi({
      ...deploymentRoutes(),
      [BRANCH_PATH]: {
        status: 404,
        body: errorBody('NotFoundException', 'Branch nope not found.'),
      },
    });

    // Act
    renderApp(PAGE_PATH);

    // Assert
    expect(await screen.findByText('Branch not found')).toBeInTheDocument();
  });
});
