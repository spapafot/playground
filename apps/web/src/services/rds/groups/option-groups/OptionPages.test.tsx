import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  AUDIT_OPTION,
  AVAILABLE_OPTIONS,
  createOptionGroup,
  MEMCACHED_OPTION,
  openSelect,
  withSettings,
} from '../groups-test-data';
import type { OptionGroup, OptionGroupOption } from '../groups-types';

const GROUP_API = '/api/rds/option-groups/lc-og';
const AUDIT_API = `${GROUP_API}/options/MARIADB_AUDIT_PLUGIN`;
const ADD_PAGE = '/rds/option-groups/lc-og/options/add';
const MODIFY_AUDIT_PAGE = '/rds/option-groups/lc-og/options/MARIADB_AUDIT_PLUGIN/modify';
const MODIFY_MEMCACHED_PAGE = '/rds/option-groups/lc-og/options/MEMCACHED/modify';
const NEW_GROUP_ID = 'sg-00000000000000021';

function groupWith(...options: OptionGroupOption[]): { optionGroup: OptionGroup } {
  return { optionGroup: createOptionGroup('lc-og', { options }) };
}

function optionRoutes(...options: OptionGroupOption[]) {
  return {
    [GROUP_API]: { body: groupWith(...options) },
    [`${GROUP_API}/available-options`]: { body: { availableOptions: AVAILABLE_OPTIONS } },
    '/api/ec2/network/security-groups': {
      body: {
        securityGroups: [
          { groupId: NEW_GROUP_ID, groupName: 'cache', description: '', vpcId: 'vpc-1' },
        ],
      },
    },
  };
}

async function chooseOption(user: ReturnType<typeof userEvent.setup>, name: string) {
  await screen.findByRole('heading', { level: 1, name: 'Add option' });
  const list = await openSelect(user, /^Option name/);
  await user.click(await list.findByRole('option', { name: new RegExp(name) }));
}

describe('Options of an option group', () => {
  describe('add', () => {
    it('should send only the settings that differ from the default', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...optionRoutes(),
        [`POST ${GROUP_API}/options`]: { status: 201, body: groupWith(AUDIT_OPTION) },
      });
      renderApp(ADD_PAGE);
      await chooseOption(user, 'MARIADB_AUDIT_PLUGIN');
      expect(screen.getByRole('textbox', { name: 'SERVER_AUDIT' })).toBeDisabled();
      await user.type(screen.getByRole('textbox', { name: 'SERVER_AUDIT_EXCL_USERS' }), 'rdsadmin');
      await user.click(
        (await openSelect(user, /^SERVER_AUDIT_EVENTS/)).getByRole('option', { name: 'QUERY_DDL' }),
      );
      await user.keyboard('{Escape}');

      // Act
      await user.click(screen.getByRole('button', { name: 'Add option' }));

      // Assert
      expect(await screen.findByRole('heading', { level: 1, name: 'lc-og' })).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', `${GROUP_API}/options`)).toEqual([
        {
          name: 'MARIADB_AUDIT_PLUGIN',
          settings: {
            SERVER_AUDIT_EXCL_USERS: 'rdsadmin',
            SERVER_AUDIT_EVENTS: 'CONNECT,QUERY,QUERY_DDL',
          },
          applyImmediately: false,
        },
      ]);
    });

    it('should open the port of an option right away', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...optionRoutes(),
        [`POST ${GROUP_API}/options`]: { status: 201, body: groupWith(MEMCACHED_OPTION) },
      });
      renderApp(ADD_PAGE);
      await chooseOption(user, 'MEMCACHED');
      expect(screen.getByRole('spinbutton', { name: 'Port' })).toHaveValue(11211);
      expect(screen.getByRole('radio', { name: 'No' })).toBeDisabled();
      await user.click(
        (await openSelect(user, /^Security groups/)).getByRole('option', { name: /cache/ }),
      );
      await user.keyboard('{Escape}');

      // Act
      await user.click(screen.getByRole('button', { name: 'Add option' }));

      // Assert
      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'POST', `${GROUP_API}/options`)).toEqual([
          {
            name: 'MEMCACHED',
            port: 11211,
            securityGroupIds: [NEW_GROUP_ID],
            applyImmediately: true,
          },
        ]),
      );
    });

    it('should refuse a missing option, a port and a setting outside the allowed values', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(optionRoutes());
      renderApp(ADD_PAGE);
      await screen.findByRole('heading', { level: 1, name: 'Add option' });

      // Act and assert
      await user.click(screen.getByRole('button', { name: 'Add option' }));
      expect(screen.getByText('Choose an option.')).toBeInTheDocument();
      await chooseOption(user, 'MEMCACHED');
      fireEvent.change(screen.getByRole('spinbutton', { name: 'Port' }), {
        target: { value: '80' },
      });
      await user.click(screen.getByRole('button', { name: 'Add option' }));
      expect(screen.getByText('Enter a port from 1150 to 65535.')).toBeInTheDocument();
      await chooseOption(user, 'MARIADB_AUDIT_PLUGIN');
      fireEvent.change(screen.getByRole('textbox', { name: 'SERVER_AUDIT_FILE_ROTATIONS' }), {
        target: { value: '101' },
      });
      await user.click(screen.getByRole('button', { name: 'Add option' }));
      expect(screen.getByText('Enter a value from 0 to 100.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', `${GROUP_API}/options`)).toEqual([]);
    });

    it('should not offer an option that the group has already', async () => {
      const user = userEvent.setup();
      mockApi(optionRoutes(AUDIT_OPTION));
      renderApp(ADD_PAGE);
      await screen.findByRole('heading', { level: 1, name: 'Add option' });

      const list = await openSelect(user, /^Option name/);

      expect(await list.findByRole('option', { name: /MARIADB_AUDIT_PLUGIN/ })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
      expect(list.getByRole('option', { name: /MEMCACHED/ })).not.toHaveAttribute('aria-disabled');
    });

    it('should say when RDS has no options for the engine', async () => {
      mockApi({
        [GROUP_API]: {
          body: {
            optionGroup: createOptionGroup('lc-og', {
              engine: 'postgres',
              majorEngineVersion: '16',
            }),
          },
        },
        [`${GROUP_API}/available-options`]: { body: { availableOptions: [] } },
      });

      renderApp(ADD_PAGE);

      expect(await screen.findByText('RDS has no options for postgres 16.')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Add option' })).toBeDisabled();
    });

    it('should offer no form for a default group', async () => {
      mockApi({
        '/api/rds/option-groups/default%3Amysql-8-0': {
          body: { optionGroup: createOptionGroup('default:mysql-8-0') },
        },
      });

      renderApp('/rds/option-groups/default%3Amysql-8-0/options/add');

      expect(await screen.findByText(/Default option groups can't be changed/)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Add option' })).not.toBeInTheDocument();
    });
  });

  describe('modify', () => {
    it('should send only the changed values with those that the form was opened with', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...optionRoutes(MEMCACHED_OPTION),
        [`PATCH ${GROUP_API}/options/MEMCACHED`]: { body: groupWith(MEMCACHED_OPTION) },
      });
      renderApp(MODIFY_MEMCACHED_PAGE);
      const port = await screen.findByRole('spinbutton', { name: 'Port' });
      expect(screen.getByRole('radio', { name: 'No' })).toBeChecked();
      fireEvent.change(port, { target: { value: '11300' } });
      expect(screen.getByRole('radio', { name: 'Yes' })).toBeChecked();
      await user.click(screen.getByRole('button', { name: /Remove sg-00000000000000013/ }));
      await user.click(
        (await openSelect(user, /^INNODB_API_ENABLE_MDL/)).getByRole('option', { name: '1' }),
      );

      // Act
      await user.click(screen.getByRole('button', { name: 'Modify option' }));

      // Assert
      expect(await screen.findByRole('heading', { level: 1, name: 'lc-og' })).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', `${GROUP_API}/options/MEMCACHED`)).toEqual([
        {
          port: 11300,
          securityGroupIds: [],
          settings: { INNODB_API_ENABLE_MDL: '1' },
          loaded: {
            port: 11211,
            securityGroupIds: ['sg-00000000000000013'],
            settings: { INNODB_API_ENABLE_MDL: '0' },
          },
          applyImmediately: true,
        },
      ]);
    });

    it('should send nothing without a change', async () => {
      const user = userEvent.setup();
      const fetchMock = mockApi(optionRoutes(AUDIT_OPTION));
      renderApp(MODIFY_AUDIT_PAGE);
      await screen.findByRole('textbox', { name: 'SERVER_AUDIT_EXCL_USERS' });

      await user.click(screen.getByRole('button', { name: 'Modify option' }));

      expect(await screen.findByRole('heading', { level: 1, name: 'lc-og' })).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', AUDIT_API)).toEqual([]);
    });

    it('should not check a stored value that the user left alone', async () => {
      // Arrange
      const user = userEvent.setup();
      const stored = withSettings(AUDIT_OPTION, { SERVER_AUDIT_FILE_ROTATIONS: '9999' });
      const fetchMock = mockApi({
        ...optionRoutes(stored),
        [`PATCH ${AUDIT_API}`]: { body: groupWith(stored) },
      });
      renderApp(MODIFY_AUDIT_PAGE);
      await user.type(
        await screen.findByRole('textbox', { name: 'SERVER_AUDIT_EXCL_USERS' }),
        'app',
      );

      // Act
      await user.click(screen.getByRole('button', { name: 'Modify option' }));

      // Assert
      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'PATCH', AUDIT_API)).toEqual([
          {
            settings: { SERVER_AUDIT_EXCL_USERS: 'app' },
            loaded: { settings: { SERVER_AUDIT_EXCL_USERS: '' } },
            applyImmediately: false,
          },
        ]),
      );
    });

    it('should name the values changed elsewhere and save again on top of them', async () => {
      // Arrange
      const user = userEvent.setup();
      const changed = withSettings(AUDIT_OPTION, {
        SERVER_AUDIT_EXCL_USERS: 'other',
        SERVER_AUDIT_FILE_ROTATIONS: '20',
      });
      const fetchMock = mockApi({
        ...optionRoutes(),
        ...changedElsewhere({
          read: `GET ${GROUP_API}`,
          save: `PATCH ${AUDIT_API}`,
          before: groupWith(AUDIT_OPTION),
          after: groupWith(changed),
          saved: { body: groupWith(changed) },
        }),
      });
      renderApp(MODIFY_AUDIT_PAGE);
      await user.type(
        await screen.findByRole('textbox', { name: 'SERVER_AUDIT_EXCL_USERS' }),
        'mine',
      );
      await user.click(screen.getByRole('button', { name: 'Modify option' }));

      // Act
      expect(await screen.findByText('SERVER_AUDIT_EXCL_USERS: other')).toBeInTheDocument();
      expect(screen.getByRole('textbox', { name: 'SERVER_AUDIT_FILE_ROTATIONS' })).toHaveValue(
        '20',
      );
      await user.click(screen.getByRole('button', { name: 'Modify option' }));

      // Assert
      expect(await screen.findByRole('heading', { level: 1, name: 'lc-og' })).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', AUDIT_API)[1]).toEqual({
        settings: { SERVER_AUDIT_EXCL_USERS: 'mine' },
        loaded: { settings: { SERVER_AUDIT_EXCL_USERS: 'other' } },
        applyImmediately: false,
      });
    });

    it('should keep the form and say so when the option was removed meanwhile', async () => {
      // Arrange
      const user = userEvent.setup();
      const message = 'The option group lc-og no longer has the option MARIADB_AUDIT_PLUGIN.';
      mockApi({
        ...optionRoutes(AUDIT_OPTION),
        [`PATCH ${AUDIT_API}`]: { status: 404, body: errorBody('OptionNotFoundFault', message) },
      });
      renderApp(MODIFY_AUDIT_PAGE);
      const users = await screen.findByRole('textbox', { name: 'SERVER_AUDIT_EXCL_USERS' });
      await user.type(users, 'mine');

      // Act
      await user.click(screen.getByRole('button', { name: 'Modify option' }));

      // Assert
      expect(await screen.findByText(message)).toBeInTheDocument();
      expect(screen.getByRole('textbox', { name: 'SERVER_AUDIT_EXCL_USERS' })).toHaveValue('mine');
    });

    it('should show another installed option when it is chosen', async () => {
      const user = userEvent.setup();
      mockApi(optionRoutes(AUDIT_OPTION, MEMCACHED_OPTION));
      renderApp(MODIFY_AUDIT_PAGE);
      await screen.findByRole('textbox', { name: 'SERVER_AUDIT_EXCL_USERS' });

      await user.click(
        (await openSelect(user, /^Installed options/)).getByRole('option', { name: /MEMCACHED/ }),
      );

      expect(await screen.findByRole('spinbutton', { name: 'Port' })).toHaveValue(11211);
      expect(screen.queryByText('SERVER_AUDIT_EXCL_USERS')).not.toBeInTheDocument();
    });

    it('should say when the group has no such option', async () => {
      mockApi(optionRoutes());

      renderApp(MODIFY_AUDIT_PAGE);

      expect(
        await screen.findByText('The option group lc-og has no option MARIADB_AUDIT_PLUGIN.'),
      ).toBeInTheDocument();
    });
  });

  describe('delete', () => {
    it('should show in the dialog why RDS refused', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        ...optionRoutes(AUDIT_OPTION),
        [`POST ${GROUP_API}/remove-options`]: {
          status: 409,
          body: errorBody('InvalidOptionGroupStateFault', 'A DB instance uses the option.'),
        },
      });
      renderApp('/rds/option-groups/lc-og');
      await user.click(
        await screen.findByRole('checkbox', { name: 'Select MARIADB_AUDIT_PLUGIN' }),
      );
      await user.click(screen.getByRole('button', { name: 'Delete option' }));
      const dialog = screen.getByRole('dialog', { name: 'Delete option' });

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await within(dialog).findByText('A DB instance uses the option.')).toBeInTheDocument();
    });

    it('should not offer a permanent option', async () => {
      const user = userEvent.setup();
      mockApi(optionRoutes({ ...AUDIT_OPTION, permanent: true }));
      renderApp('/rds/option-groups/lc-og');
      await user.click(
        await screen.findByRole('checkbox', { name: 'Select MARIADB_AUDIT_PLUGIN' }),
      );

      await user.click(screen.getByRole('button', { name: 'Delete option' }));

      const dialog = screen.getByRole('dialog', { name: 'Delete option' });
      expect(within(dialog).getByRole('button', { name: 'Delete' })).toBeDisabled();
    });
  });
});
