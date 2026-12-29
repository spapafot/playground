import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import { ssmPaths } from '../ssm-paths';
import {
  API_URL,
  createParameter,
  DEFAULT_SETTINGS,
  DELETE_URL,
  filteredUrl,
  PARAMETERS_URL,
  SETTINGS_URL,
} from '../ssm-test-data';

const NAMES = ['/app/prod/url', '/app/prod/api.key', 'flag'];
const PARAMETERS = NAMES.map((name) => createParameter(name));
const PUBLIC_NAME = '/aws/service/ecs/optimized-ami/amazon-linux-2/recommended';

function rowOf(name: string): HTMLElement {
  const row = screen.getByRole('link', { name }).closest('tr');
  if (!row) throw new Error(`No row for ${name}`);
  return row;
}

async function select(user: ReturnType<typeof userEvent.setup>, name: string): Promise<void> {
  await screen.findByRole('link', { name });
  await user.click(within(rowOf(name)).getByRole('checkbox'));
}

beforeEach(() => {
  window.localStorage.clear();
});

describe('ParameterStorePage', () => {
  describe('My parameters', () => {
    it('should list the parameters with links that keep the slashes of a name', async () => {
      // Arrange
      mockApi({ [PARAMETERS_URL]: { body: { parameters: PARAMETERS } } });

      // Act
      renderApp(ssmPaths.parameters);

      // Assert
      expect(await screen.findByRole('link', { name: '/app/prod/api.key' })).toHaveAttribute(
        'href',
        '/ssm/parameters/%2Fapp%2Fprod%2Fapi.key/overview',
      );
      expect(within(rowOf('flag')).getByText('Fri, 02 Jan 2026 10:00:00 GMT')).toBeInTheDocument();
      expect(document.title).toBe(
        'My parameters | AWS Systems Manager - Parameter Store | us-east-1',
      );
    });

    it('should let Parameter Store find the parameters of a search', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [PARAMETERS_URL]: { body: { parameters: PARAMETERS } },
        [filteredUrl([{ key: 'Name', option: 'Contains', values: ['key'] }])]: {
          body: { parameters: [PARAMETERS[1]] },
        },
      });
      renderApp(ssmPaths.parameters);
      await screen.findByRole('link', { name: 'flag' });

      // Act
      await user.type(screen.getByRole('combobox', { name: 'Filter parameters' }), 'key');
      await user.click(await screen.findByRole('option', { name: 'Use: "key"' }));

      // Assert
      await waitFor(() =>
        expect(screen.queryByRole('link', { name: 'flag' })).not.toBeInTheDocument(),
      );
      expect(screen.getByRole('link', { name: '/app/prod/api.key' })).toBeInTheDocument();
    });

    it('should delete several parameters and keep the dialog when that fails', async () => {
      // Arrange
      const user = userEvent.setup();
      let answer: { status?: number; body: unknown } = {
        status: 503,
        body: errorBody('EMULATOR_UNREACHABLE', 'The emulator is not reachable.'),
      };
      const fetchMock = mockApi({
        [PARAMETERS_URL]: { body: { parameters: PARAMETERS } },
        [DELETE_URL]: () => answer,
      });
      renderApp(ssmPaths.parameters);
      await select(user, '/app/prod/url');
      await select(user, 'flag');
      expect(screen.getByRole('button', { name: 'Edit' })).toBeDisabled();

      // Act
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = screen.getByRole('dialog', { name: 'Delete parameters' });
      await user.click(within(dialog).getByRole('button', { name: 'Delete parameters' }));

      // Assert
      await expectErrorInDialog('Delete parameters', {
        header: 'Failed to delete the parameters',
        message: 'The emulator is not reachable.',
      });
      answer = {
        body: {
          deletion: { deletedNames: ['/app/prod/url'], missingNames: ['flag'], failure: null },
        },
      };
      await user.click(within(dialog).getByRole('button', { name: 'Delete parameters' }));
      expect(await screen.findByText('2 parameters were deleted.')).toBeInTheDocument();
      expect(screen.queryByRole('dialog', { name: 'Delete parameters' })).not.toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', DELETE_URL)[1]).toEqual({
        names: ['/app/prod/url', 'flag'],
      });
    });

    it('should keep only what is left when a deletion stops halfway', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [PARAMETERS_URL]: { body: { parameters: PARAMETERS } },
        [DELETE_URL]: {
          body: {
            deletion: {
              deletedNames: ['/app/prod/url'],
              missingNames: [],
              failure: { names: ['flag'], message: 'Slow down.' },
            },
          },
        },
      });
      renderApp(ssmPaths.parameters);
      await select(user, '/app/prod/url');
      await select(user, 'flag');
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = within(screen.getByRole('dialog', { name: 'Delete parameters' }));

      // Act
      await user.click(dialog.getByRole('button', { name: 'Delete parameters' }));

      // Assert
      expect(await screen.findByText('Parameter /app/prod/url was deleted.')).toBeInTheDocument();
      await expectErrorInDialog('Delete parameters', {
        header: 'Failed to delete the parameters',
        message: 'Slow down.',
      });
      expect(dialog.queryByText('/app/prod/url')).toBeNull();
      await user.click(dialog.getByRole('button', { name: 'Delete parameters' }));
      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'POST', DELETE_URL)[1]).toEqual({ names: ['flag'] }),
      );
    });

    it('should offer a retry when the list cannot be read', async () => {
      // Arrange
      const user = userEvent.setup();
      let isDown = true;
      mockApi({
        [PARAMETERS_URL]: () =>
          isDown
            ? { status: 503, body: errorBody('EMULATOR_UNREACHABLE', 'Not reachable') }
            : { body: { parameters: PARAMETERS } },
      });
      renderApp(ssmPaths.parameters);
      expect(await screen.findByText('Failed to load parameters')).toBeInTheDocument();
      expect(screen.queryByText('No parameters')).not.toBeInTheDocument();

      // Act
      isDown = false;
      await user.click(screen.getByRole('button', { name: 'Retry' }));

      // Assert
      expect(await screen.findByRole('link', { name: 'flag' })).toBeInTheDocument();
    });

    it('should keep the announcement away once it was dismissed', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ [PARAMETERS_URL]: { body: { parameters: [] } } });
      const { unmount } = renderApp(ssmPaths.parameters);

      // Act
      await user.click(
        await screen.findByRole('button', { name: 'Dismiss validated data types announcement' }),
      );
      unmount();
      renderApp(ssmPaths.parameters);

      // Assert
      expect(await screen.findByText('No parameters')).toBeInTheDocument();
      expect(screen.queryByText('New: validated parameter data types')).not.toBeInTheDocument();
    });
  });

  describe('Public parameters', () => {
    it('should load the parameters of the chosen service only', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [`${API_URL}/public-parameters/services`]: { body: { services: ['ecs', 'eks'] } },
        [`${API_URL}/public-parameters?service=ecs`]: {
          body: { parameters: [createParameter(PUBLIC_NAME, { lastModifiedUser: null })] },
        },
      });
      renderApp(ssmPaths.listTab('public-parameters'));
      const serviceSelect = await screen.findByRole('button', { name: /Select a service/ });
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes('?service='))).toBe(false);

      // Act
      await user.click(serviceSelect);
      await user.click(await screen.findByRole('option', { name: 'ecs' }));

      // Assert
      expect(await screen.findByRole('link', { name: PUBLIC_NAME })).toBeInTheDocument();
    });
  });

  describe('Settings', () => {
    it('should show the settings and lead to their form', async () => {
      // Arrange
      mockApi({ [SETTINGS_URL]: { body: DEFAULT_SETTINGS } });

      // Act
      renderApp(ssmPaths.listTab('settings'));

      // Assert
      expect(await screen.findByText('Standard throughput')).toBeInTheDocument();
      expect(document.title).toMatch(/^Settings \|/);
      expect(screen.getByRole('link', { name: 'Manage settings' })).toHaveAttribute(
        'href',
        ssmPaths.manageSettings,
      );
    });
  });
});
