import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { AUDIT_OPTION, createOptionGroup, ENGINE_VERSIONS, openSelect } from '../groups-test-data';

const LIST_API = '/api/rds/option-groups';
const DEFAULT_NAME = 'default:mysql-8-0';
const DEFAULT_API = `${LIST_API}/${encodeURIComponent(DEFAULT_NAME)}`;

function listRoutes() {
  return {
    [LIST_API]: {
      body: {
        optionGroups: [
          createOptionGroup(DEFAULT_NAME),
          createOptionGroup('lc-audit', { options: [AUDIT_OPTION] }),
        ],
      },
    },
  };
}

describe('Option groups', () => {
  describe('list', () => {
    it('should list the groups with their options', async () => {
      mockApi(listRoutes());

      renderApp('/rds/option-groups');

      expect(await screen.findByRole('link', { name: 'lc-audit' })).toBeInTheDocument();
      expect(screen.getByText('MARIADB_AUDIT_PLUGIN')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /Option groups/ })).toHaveTextContent('(2)');
      expect(screen.getByRole('button', { name: 'Create group' })).toBeInTheDocument();
    });

    it.each(['Add option', 'Modify option'])('should open "%s" for a group', async (action) => {
      const user = userEvent.setup();
      const optionGroup = createOptionGroup('lc-audit', { options: [AUDIT_OPTION] });
      mockApi({ ...listRoutes(), [`${LIST_API}/lc-audit`]: { body: { optionGroup } } });
      renderApp('/rds/option-groups');
      await user.click(await screen.findByRole('checkbox', { name: 'Select lc-audit' }));

      await user.click(screen.getByRole('button', { name: action }));

      expect(await screen.findByRole('heading', { level: 1, name: action })).toBeInTheDocument();
    });

    it('should not delete a default group', async () => {
      const user = userEvent.setup();
      mockApi(listRoutes());
      renderApp('/rds/option-groups');

      await user.click(await screen.findByRole('checkbox', { name: `Select ${DEFAULT_NAME}` }));

      expect(screen.getByRole('button', { name: 'Delete option group' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Delete option' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Modify option' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Add option' })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
    });

    it('should remove the chosen option from the selected group', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...listRoutes(),
        [`POST ${LIST_API}/lc-audit/remove-options`]: {
          body: { optionGroup: createOptionGroup('lc-audit') },
        },
      });
      renderApp('/rds/option-groups');
      await user.click(await screen.findByRole('checkbox', { name: 'Select lc-audit' }));
      await user.click(screen.getByRole('button', { name: 'Delete option' }));
      const dialog = screen.getByRole('dialog', { name: 'Delete option' });
      await user.click(within(dialog).getByRole('button', { name: /^Options/ }));
      await user.click(screen.getByRole('option', { name: /MARIADB_AUDIT_PLUGIN/ }));
      await user.keyboard('{Escape}');
      await user.click(within(dialog).getByRole('radio', { name: 'No' }));

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'POST', `${LIST_API}/lc-audit/remove-options`)).toEqual([
          { optionNames: ['MARIADB_AUDIT_PLUGIN'], applyImmediately: false },
        ]),
      );
    });

    it('should report a group in use and keep it selected', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        ...listRoutes(),
        [`DELETE ${LIST_API}/lc-audit`]: {
          status: 409,
          body: errorBody('InvalidOptionGroupStateFault', 'The option group is in use.'),
        },
      });
      renderApp('/rds/option-groups');
      await user.click(await screen.findByRole('checkbox', { name: 'Select lc-audit' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Delete option group' }));
      await user.click(
        within(screen.getByRole('dialog', { name: 'Delete option group?' })).getByRole('button', {
          name: 'Delete',
        }),
      );

      // Assert
      expect(await screen.findByText('The option group is in use.')).toBeInTheDocument();
      expect(screen.getByRole('checkbox', { name: 'Select lc-audit' })).toBeChecked();
    });
  });

  describe('create', () => {
    it('should create a group for the chosen engine and major version', async () => {
      // Arrange
      const user = userEvent.setup();
      const created = createOptionGroup('lc-new', { engine: 'mysql', majorEngineVersion: '8.0' });
      const fetchMock = mockApi({
        '/api/rds/engine-versions?engine=mariadb': {
          body: { versions: ENGINE_VERSIONS.filter((version) => version.engine === 'mariadb') },
        },
        '/api/rds/engine-versions?engine=mysql': {
          body: { versions: ENGINE_VERSIONS.filter((version) => version.engine === 'mysql') },
        },
        [`POST ${LIST_API}`]: { status: 201, body: { optionGroup: created } },
        [`${LIST_API}/lc-new`]: { body: { optionGroup: created } },
      });
      renderApp('/rds/option-groups/create');
      await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'lc-new');
      await user.type(screen.getByRole('textbox', { name: 'Description' }), 'New group');
      await user.click((await openSelect(user, /^Engine/)).getByRole('option', { name: 'mysql' }));
      expect(await screen.findByText('8.4')).toBeInTheDocument();
      await user.click(
        (await openSelect(user, /^Major engine version/)).getByRole('option', { name: '8.0' }),
      );

      // Act
      await user.click(screen.getByRole('button', { name: 'Create' }));

      // Assert
      expect(await screen.findByRole('heading', { level: 1, name: 'lc-new' })).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', LIST_API)).toEqual([
        { name: 'lc-new', description: 'New group', engine: 'mysql', majorEngineVersion: '8.0' },
      ]);
    });
  });

  describe('details', () => {
    it('should show a default group with Copy but without Delete', async () => {
      mockApi({ [DEFAULT_API]: { body: { optionGroup: createOptionGroup(DEFAULT_NAME) } } });

      renderApp(`/rds/option-groups/${encodeURIComponent(DEFAULT_NAME)}`);

      expect(
        await screen.findByRole('heading', { level: 1, name: DEFAULT_NAME }),
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Copy' })).toBeEnabled();
      expect(screen.getByText('This option group has no options.')).toBeInTheDocument();
    });

    it('should list the options with their settings', async () => {
      mockApi({
        [`${LIST_API}/lc-audit`]: {
          body: {
            optionGroup: createOptionGroup('lc-audit', {
              options: [AUDIT_OPTION],
              copiedFrom: DEFAULT_NAME,
              copyTime: '2026-11-21T07:55:11.956Z',
            }),
          },
        },
      });

      renderApp('/rds/option-groups/lc-audit');

      const table = await screen.findByRole('table', { name: 'Options' });
      expect(within(table).getByText('SERVER_AUDIT_EVENTS: CONNECT,QUERY')).toBeInTheDocument();
      expect(screen.getByText(DEFAULT_NAME)).toBeInTheDocument();
    });
  });
});
