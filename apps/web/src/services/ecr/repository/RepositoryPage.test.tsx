import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createImage, createRepository, digestOf, repositoryApiUrl } from '../ecr-test-data';

const NAME = 'team/app';
const PAGE_PATH = `/ecr/private-registry/repositories/${encodeURIComponent(NAME)}`;
const NOW = new Date('2026-11-20T15:00:00.000Z');
const HOUR_MS = 3_600_000;
const POLICY = JSON.stringify({
  Version: '2012-10-17',
  Statement: [{ Sid: 'AllowPull', Effect: 'Allow', Action: 'ecr:BatchGetImage' }],
});

const repository = createRepository(NAME, { tagMutabilityExclusions: ['latest'] });
const tagged = createImage(['v1', 'latest'], { lastPulledAt: '2026-11-20T15:03:53.115Z' });
const untagged = createImage([], { digest: digestOf('c'), sizeInBytes: 2490 });

function pullCountsUrl(hours: number, period: number): string {
  const startTime = NOW.getTime() - hours * HOUR_MS;
  return repositoryApiUrl(
    NAME,
    `/pull-counts?startTime=${startTime}&endTime=${NOW.getTime()}&period=${period}`,
  );
}

function pageRoutes(extra: Parameters<typeof mockApi>[0] = {}) {
  return {
    [repositoryApiUrl(NAME)]: { body: { repository } },
    [repositoryApiUrl(NAME, '/images')]: { body: { images: [tagged, untagged] } },
    [repositoryApiUrl(NAME, '/policy')]: { body: { policy: POLICY } },
    [repositoryApiUrl(NAME, '/scan-settings')]: {
      body: { scanSettings: { scanFrequency: 'SCAN_ON_PUSH', appliedFilters: [] } },
    },
    [repositoryApiUrl(NAME, '/lifecycle-policy')]: { body: { policy: '{"rules":[{},{}]}' } },
    [repositoryApiUrl(NAME, '/tags')]: { body: { tags: { env: 'dev', team: 'web' } } },
    [pullCountsUrl(3, 60)]: {
      body: {
        metrics: [
          {
            id: 'pullCount',
            label: 'Repository pull count',
            points: [{ timestamp: '2026-11-20T14:30:00.000Z', value: 2 }],
          },
        ],
      },
    },
    ...extra,
  };
}

describe('RepositoryPage', () => {
  beforeEach(() => {
    // Only Date is faked: the pull counts graph asks for a window that ends now
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('Images tab', () => {
    it('should open on the Images tab and list the images like the console', async () => {
      // Arrange
      mockApi(pageRoutes());

      // Act
      renderApp(PAGE_PATH);

      // Assert
      expect(await screen.findByRole('heading', { level: 1, name: NAME })).toBeInTheDocument();
      expect(await screen.findByText('v1, latest')).toBeInTheDocument();
      const row = screen.getByText('v1, latest').closest('tr');
      if (!row) throw new Error('No image row');
      expect(within(row).getByText('Image')).toBeInTheDocument();
      expect(within(row).getByText('420.85')).toBeInTheDocument();
      expect(within(row).getByText(tagged.digest)).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /^Images/ })).toHaveTextContent('(2)');
      expect(screen.getByRole('tab', { name: 'Images' })).toHaveAttribute('aria-selected', 'true');
    });

    it('should list the repository under Repositories in the side navigation', async () => {
      // Arrange
      mockApi(pageRoutes());

      // Act
      renderApp(PAGE_PATH);

      // Assert
      await screen.findByRole('heading', { level: 1, name: NAME });
      const navigation = screen.getByRole('navigation', { name: 'Service navigation' });
      expect(within(navigation).getByRole('link', { name: NAME })).toHaveAttribute(
        'href',
        PAGE_PATH,
      );
      expect(within(navigation).getByRole('link', { name: 'Repositories' })).toBeInTheDocument();
    });

    it('should delete the selected images in one batch', async () => {
      // Arrange
      const user = userEvent.setup();
      let isDeleted = false;
      const fetchMock = mockApi(
        pageRoutes({
          [repositoryApiUrl(NAME, '/images')]: () => ({
            body: { images: isDeleted ? [] : [tagged, untagged] },
          }),
          [`POST ${repositoryApiUrl(NAME, '/images/batch-delete')}`]: () => {
            isDeleted = true;
            return { body: { deleted: [tagged.digest, untagged.digest], failures: [] } };
          },
        }),
      );
      renderApp(PAGE_PATH);
      await user.click(await screen.findByRole('checkbox', { name: 'select all active images' }));
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = await screen.findByRole('dialog', { name: 'Delete 2 images' });

      // Act
      await user.type(within(dialog).getByRole('textbox'), 'delete');
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(
        await screen.findByText(`Successfully deleted 2 images from ${NAME}.`),
      ).toBeInTheDocument();
      expect(
        getRequestBodies(fetchMock, 'POST', repositoryApiUrl(NAME, '/images/batch-delete')),
      ).toEqual([{ digests: [tagged.digest, untagged.digest] }]);
    });

    it('should enable Copy URI and Details only for one selected image', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi(pageRoutes());
      renderApp(PAGE_PATH);
      const details = await screen.findByRole('button', { name: 'Details' });
      expect(details).toBeDisabled();

      // Act
      await user.click(await screen.findByRole('checkbox', { name: 'Select v1' }));

      // Assert
      expect(screen.getByRole('button', { name: 'Details' })).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Copy URI' })).toBeEnabled();
    });
  });

  it('should start a scan of the selected image from the Images tab', async () => {
    // Arrange
    const user = userEvent.setup();
    const scanUrl = repositoryApiUrl(NAME, `/images/${encodeURIComponent(tagged.digest)}/scan`);
    const fetchMock = mockApi(pageRoutes({ [`POST ${scanUrl}`]: { status: 204 } }));
    renderApp(PAGE_PATH);
    await user.click(await screen.findByRole('checkbox', { name: 'Select v1' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Scan' }));

    // Assert
    expect(await screen.findByText(/^The scan of v1 was started/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', scanUrl)).toHaveLength(1);
  });

  describe('Summary tab', () => {
    it('should show the repository details, configuration counts and pull counts', async () => {
      // Arrange
      mockApi(pageRoutes());

      // Act
      renderApp(`${PAGE_PATH}?tab=summary`);

      // Assert
      expect(await screen.findByText('Repository details')).toBeInTheDocument();
      expect(screen.getByText(repository.arn)).toBeInTheDocument();
      expect(screen.getByText('127.0.0.1:9297/team/app')).toBeInTheDocument();
      expect(screen.getByText('latest')).toBeInTheDocument();
      expect(await screen.findByRole('link', { name: '1 statement' })).toHaveAttribute(
        'href',
        `${PAGE_PATH}?tab=permissions`,
      );
      expect(await screen.findByRole('link', { name: '2 repository tags' })).toHaveAttribute(
        'href',
        `${PAGE_PATH}?tab=tags`,
      );
      expect(screen.getByRole('region', { name: `${NAME} pull counts` })).toBeInTheDocument();
      expect(await screen.findByRole('link', { name: '2 rules' })).toHaveAttribute(
        'href',
        `${PAGE_PATH}?tab=lifecycle`,
      );
      expect(await screen.findByText('Scan on push')).toBeInTheDocument();
    });
  });

  describe('Permissions tab', () => {
    it('should show the policy and save an edited one', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(
        pageRoutes({ [`PUT ${repositoryApiUrl(NAME, '/policy')}`]: { status: 204 } }),
      );
      renderApp(`${PAGE_PATH}?tab=permissions`);
      expect(await screen.findByLabelText('Repository policy')).toHaveTextContent('AllowPull');

      // Act
      await user.click(screen.getByRole('button', { name: 'Edit policy JSON' }));
      const dialog = await screen.findByRole('dialog', { name: 'Edit policy JSON' });
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      // Assert
      expect(
        await screen.findByText(`Successfully updated the policy of ${NAME}.`),
      ).toBeInTheDocument();
      const [body] = getRequestBodies(fetchMock, 'PUT', repositoryApiUrl(NAME, '/policy')) as {
        policy: string;
        loaded: string;
      }[];
      expect(JSON.parse(body?.policy ?? '{}')).toEqual(JSON.parse(POLICY));
      expect(body?.loaded).toBe(POLICY);
    });

    describe('when the policy changed since the page loaded it', () => {
      const POLICY_URL = repositoryApiUrl(NAME, '/policy');
      const OTHER_POLICY = JSON.stringify({ Statement: [{ Sid: 'Theirs', Effect: 'Deny' }] });

      async function openChangedPolicy() {
        let hasChanged = false;
        const answerChange = () => {
          if (hasChanged) return { status: 204 };
          hasChanged = true;
          return {
            status: 409,
            body: errorBody(
              'ChangedSinceLoadedException',
              'The repository policy changed since you opened this page.',
            ),
          };
        };
        const fetchMock = mockApi(
          pageRoutes({
            [POLICY_URL]: () => ({ body: { policy: hasChanged ? OTHER_POLICY : POLICY } }),
            [`PUT ${POLICY_URL}`]: answerChange,
            [`DELETE ${POLICY_URL}`]: answerChange,
          }),
        );
        renderApp(`${PAGE_PATH}?tab=permissions`);
        await screen.findByLabelText('Repository policy');
        return fetchMock;
      }

      it('should keep the typed policy, show the stored one and save over it', async () => {
        // Arrange
        const user = userEvent.setup();
        const fetchMock = await openChangedPolicy();
        await user.click(screen.getByRole('button', { name: 'Edit policy JSON' }));
        const dialog = await screen.findByRole('dialog', { name: 'Edit policy JSON' });
        const typed = JSON.stringify({ Statement: [{ Sid: 'Typed' }] });
        fireEvent.change(within(dialog).getByLabelText('Repository policy'), {
          target: { value: typed },
        });

        // Act
        await user.click(within(dialog).getByRole('button', { name: 'Save' }));

        // Assert
        await within(dialog).findByText('The repository policy changed since you opened this page');
        expect(within(dialog).getByLabelText('Repository policy')).toHaveValue(typed);
        expect(within(dialog).getByLabelText('Stored repository policy')).toHaveTextContent(
          'Theirs',
        );

        // Act
        await user.click(within(dialog).getByRole('button', { name: 'Save' }));

        // Assert
        await screen.findByText(`Successfully updated the policy of ${NAME}.`);
        expect(getRequestBodies(fetchMock, 'PUT', POLICY_URL)).toEqual([
          { policy: typed, loaded: POLICY },
          { policy: typed, loaded: OTHER_POLICY },
        ]);
      });

      it('should delete nothing and show the new policy', async () => {
        // Arrange
        const user = userEvent.setup();
        const fetchMock = await openChangedPolicy();

        // Act
        await user.click(screen.getByRole('button', { name: 'Delete policy' }));
        const dialog = await screen.findByRole('dialog', { name: 'Delete policy?' });
        await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

        // Assert
        expect(await screen.findByText('Failed to delete policy')).toBeInTheDocument();
        expect(await screen.findByText(/Theirs/)).toBeInTheDocument();
        expect(getRequestBodies(fetchMock, 'DELETE', POLICY_URL)).toEqual([{ loaded: POLICY }]);
      });
    });

    it('should offer to write a policy when the repository has none', async () => {
      // Arrange
      mockApi(pageRoutes({ [repositoryApiUrl(NAME, '/policy')]: { body: { policy: null } } }));

      // Act
      renderApp(`${PAGE_PATH}?tab=permissions`);

      // Assert
      expect(await screen.findByText('No policy')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Delete policy' })).toBeDisabled();
    });
  });

  describe('Repository tags tab', () => {
    it('should list the tags and replace them through Manage tags', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(
        pageRoutes({ [`PUT ${repositoryApiUrl(NAME, '/tags')}`]: { status: 204 } }),
      );
      renderApp(`${PAGE_PATH}?tab=tags`);
      expect(await screen.findByText('env')).toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('button', { name: 'Manage tags' }));
      const dialog = await screen.findByRole('dialog', { name: 'Manage tags' });
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      // Assert
      expect(
        await screen.findByText(`Successfully updated the tags of ${NAME}.`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', repositoryApiUrl(NAME, '/tags'))).toEqual([
        { tags: { env: 'dev', team: 'web' } },
      ]);
    });
  });

  it('should show the not found state for a missing repository', async () => {
    // Arrange
    mockApi({});

    // Act
    renderApp('/ecr/private-registry/repositories/gone');

    // Assert
    expect(await screen.findByText('Repository not found')).toBeInTheDocument();
  });
});
