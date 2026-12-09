import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { makeApp, makeBranch, makeJob } from '../deployments/test-fixtures';
import { resetNavbarState } from '../ui';
import {
  buildSpecFor,
  clearGitDraft,
  getGitDraft,
  startGitDraft,
  updateGitDraft,
} from './git-draft';

const CREATE_GIT_PATH = '/api/amplify/create/git';
const REPOSITORY = 'https://github.com/owner/my-site.git';

function overviewRoutes() {
  return {
    '/api/amplify/apps/d1abc': { body: { app: makeApp({ repository: REPOSITORY }) } },
    '/api/amplify/apps/d1abc/branches': {
      body: { branches: [makeBranch({ branchName: 'main' })] },
    },
    '/api/amplify/apps/d1abc/branches/main/jobs': {
      body: { jobs: [makeJob({ status: 'FAILED', jobType: 'RELEASE' })] },
    },
    '/api/amplify/apps/d1abc/domains': { body: { domains: [] } },
  };
}

describe('Git create steps', () => {
  afterEach(() => {
    resetNavbarState();
    clearGitDraft();
  });

  describe('step 2, Add repository and branch', () => {
    it('should keep Next disabled until the repository and branch are valid', async () => {
      // Arrange
      mockApi({});
      const user = userEvent.setup();
      renderApp('/amplify/create/repo-branch');
      const repository = await screen.findByRole('textbox', { name: /Repository URL/ });

      // Act
      await user.type(repository, 'http://insecure.example.com/repo');
      await user.click(screen.getByRole('textbox', { name: /Select branch/ }));

      // Assert
      expect(screen.getByText('Enter an https:// URL.')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    });

    it('should ask for the root directory of a monorepo and save the draft on Next', async () => {
      // Arrange
      mockApi({});
      const user = userEvent.setup();
      renderApp('/amplify/create/repo-branch');
      await user.type(await screen.findByRole('textbox', { name: /Repository URL/ }), REPOSITORY);
      await user.type(screen.getByRole('textbox', { name: /Select branch/ }), 'main');

      // Act
      await user.click(screen.getByRole('checkbox', { name: 'My app is a monorepo' }));
      const next = screen.getByRole('button', { name: 'Next' });
      const isDisabledWithoutRoot = next.hasAttribute('disabled');
      await user.type(screen.getByRole('textbox', { name: 'Monorepo root directory' }), 'apps/web');
      await user.click(next);

      // Assert
      expect(isDisabledWithoutRoot).toBe(true);
      expect(await screen.findByRole('heading', { name: 'App settings' })).toBeInTheDocument();
      expect(getGitDraft()).toMatchObject({
        repository: REPOSITORY,
        branchName: 'main',
        isMonorepo: true,
        monorepoRoot: 'apps/web',
      });
    });
  });

  describe('step 3, App settings', () => {
    it('should go back to step 1 without a draft', async () => {
      // Arrange
      mockApi({});

      // Act
      renderApp('/amplify/create/app-settings');

      // Assert
      expect(
        await screen.findByRole('heading', { name: 'Start building with Amplify' }),
      ).toBeInTheDocument();
    });

    it('should prefill the app name and refuse a bad variable name', async () => {
      // Arrange
      startGitDraft('github');
      updateGitDraft({ repository: REPOSITORY, branchName: 'main' });
      mockApi({ '/api/iam/roles': { body: { roles: [] } } });
      const user = userEvent.setup();
      renderApp('/amplify/create/app-settings');
      expect(await screen.findByRole('textbox', { name: 'App name' })).toHaveValue('my-site');

      // Act
      await user.click(screen.getByText('Advanced settings'));
      await user.click(screen.getByRole('button', { name: 'Add new' }));
      await user.type(screen.getByRole('textbox', { name: 'Key' }), '1BAD');
      await user.click(screen.getByRole('button', { name: 'Next' }));

      // Assert
      expect(
        screen.getByText('Use letters, digits and underscores, not starting with a digit.'),
      ).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'App settings' })).toBeInTheDocument();
    });
  });

  describe('step 4, Review', () => {
    function prepareDraft(): void {
      startGitDraft('github');
      updateGitDraft({
        repository: REPOSITORY,
        branchName: 'main',
        appName: 'my-site',
        environmentVariables: [{ id: 1, key: 'API_URL', value: 'https://api.example.com' }],
        serviceRoleArn: 'arn:aws:iam::000000000000:role/amplify-role',
      });
    }

    it('should create the app with the draft and open the overview', async () => {
      // Arrange
      prepareDraft();
      const fetchMock = mockApi({
        [`POST ${CREATE_GIT_PATH}`]: {
          status: 201,
          body: {
            app: makeApp({ repository: REPOSITORY }),
            branch: makeBranch({ branchName: 'main' }),
            job: makeJob({ status: 'PENDING', jobType: 'RELEASE' }),
          },
        },
        ...overviewRoutes(),
      });
      const user = userEvent.setup();
      renderApp('/amplify/create/review');
      expect(await screen.findByText('amplify-role')).toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('button', { name: 'Save and deploy' }));

      // Assert
      expect(await screen.findByText('my-site: Overview')).toBeInTheDocument();
      expect(await screen.findByText('Failed')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', CREATE_GIT_PATH)).toEqual([
        {
          appName: 'my-site',
          repository: REPOSITORY,
          branchName: 'main',
          buildSpec: buildSpecFor('npm run build', 'dist'),
          environmentVariables: { API_URL: 'https://api.example.com' },
          iamServiceRoleArn: 'arn:aws:iam::000000000000:role/amplify-role',
        },
      ]);
      expect(getGitDraft()).toBeNull();
    });

    it('should show the error above the footer when the create fails', async () => {
      // Arrange
      prepareDraft();
      mockApi({
        [`POST ${CREATE_GIT_PATH}`]: {
          status: 400,
          body: errorBody('VALIDATION_ERROR', 'Enter an https:// repository URL'),
        },
      });
      const user = userEvent.setup();
      renderApp('/amplify/create/review');

      // Act
      fireEvent.click(await screen.findByRole('button', { name: 'Save and deploy' }));

      // Assert
      expect(await screen.findByText('The app could not be created')).toBeInTheDocument();
      expect(screen.getByText('Enter an https:// repository URL')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Edit repository details' }));
      expect(
        await screen.findByRole('heading', { name: 'Add repository and branch' }),
      ).toBeInTheDocument();
    });
  });
});
