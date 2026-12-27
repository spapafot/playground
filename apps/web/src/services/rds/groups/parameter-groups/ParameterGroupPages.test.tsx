import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  createParameter,
  createParameterGroup,
  ENGINE_VERSIONS,
  openSelect,
} from '../groups-test-data';

const INSTANCE_API = '/api/rds/parameter-groups';
const CLUSTER_API = '/api/rds/cluster-parameter-groups';

function listRoutes() {
  return {
    [INSTANCE_API]: {
      body: {
        parameterGroups: [
          createParameterGroup('lc-custom'),
          createParameterGroup('default.postgres16'),
        ],
      },
    },
    [CLUSTER_API]: {
      body: {
        parameterGroups: [
          createParameterGroup('lc-custom', { kind: 'cluster', family: 'aurora-postgresql17' }),
        ],
      },
    },
  };
}

describe('Parameter groups', () => {
  describe('list', () => {
    it('should list custom DB and DB cluster parameter groups on the Custom tab', async () => {
      mockApi(listRoutes());

      renderApp('/rds/parameter-groups');

      const table = await screen.findByRole('table', { name: 'Custom parameter groups' });
      await within(table).findAllByRole('link', { name: 'lc-custom' });
      expect(within(table).getByText('DB Parameter Group')).toBeInTheDocument();
      expect(within(table).getByText('DB Cluster Parameter Group')).toBeInTheDocument();
      expect(within(table).queryByText('default.postgres16')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Create parameter group' })).toBeInTheDocument();
    });

    it('should list the default groups on the Default tab', async () => {
      mockApi(listRoutes());

      renderApp('/rds/parameter-groups?tab=default');

      const table = await screen.findByRole('table', { name: 'Default parameter groups' });
      expect(await within(table).findByRole('link', { name: 'default.postgres16' })).toBeVisible();
      expect(
        screen.queryByRole('button', { name: 'Create parameter group' }),
      ).not.toBeInTheDocument();
      expect(screen.getByPlaceholderText('Filter by default parameter groups')).toBeInTheDocument();
    });

    it('should delete the selected cluster group through its own API', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...listRoutes(),
        [`DELETE ${CLUSTER_API}/lc-custom`]: { status: 204 },
      });
      renderApp('/rds/parameter-groups');
      const table = await screen.findByRole('table', { name: 'Custom parameter groups' });
      await within(table).findAllByRole('link', { name: 'lc-custom' });
      const clusterRow = within(table)
        .getAllByRole('row')
        .find((row) => within(row).queryByText('DB Cluster Parameter Group'));
      await user.click(within(clusterRow as HTMLElement).getByRole('checkbox'));

      // Act
      await user.click(screen.getByRole('button', { name: 'Actions' }));
      await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
      const dialog = screen.getByRole('dialog', { name: 'Delete parameter group?' });
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(
        await screen.findByText('Successfully deleted parameter group lc-custom.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'DELETE', `${CLUSTER_API}/lc-custom`)).toHaveLength(1);
      expect(getRequestBodies(fetchMock, 'DELETE', `${INSTANCE_API}/lc-custom`)).toHaveLength(0);
    });
  });

  describe('compare', () => {
    const DEFAULT_API = `${INSTANCE_API}/default.postgres16`;
    const COMPARE_PATH =
      '/rds/parameter-groups/compare?type=instance&first=lc-custom&second=default.postgres16';

    function compareRoutes() {
      return {
        ...listRoutes(),
        [`${INSTANCE_API}/lc-custom`]: {
          body: { parameterGroup: createParameterGroup('lc-custom') },
        },
        [DEFAULT_API]: { body: { parameterGroup: createParameterGroup('default.postgres16') } },
        [`${INSTANCE_API}/lc-custom/parameters`]: {
          body: {
            parameters: [
              createParameter('work_mem', { value: '8192' }),
              createParameter('jit', { value: '1' }),
              createParameter('only_custom', { value: 'on' }),
            ],
          },
        },
        [`${DEFAULT_API}/parameters`]: {
          body: {
            parameters: [
              createParameter('work_mem', { value: '4096' }),
              createParameter('jit', { value: '1' }),
            ],
          },
        },
      };
    }

    it('should compare a custom group with a default group from the other tab', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi(compareRoutes());
      renderApp('/rds/parameter-groups?tab=default');
      await user.click(await screen.findByRole('checkbox', { name: 'Select default.postgres16' }));
      await user.click(screen.getByRole('tab', { name: 'Custom' }));
      const table = await screen.findByRole('table', { name: 'Custom parameter groups' });
      const instanceRow = within(table)
        .getAllByRole('row')
        .find((row) => within(row).queryByText('DB Parameter Group'));
      await user.click(within(instanceRow as HTMLElement).getByRole('checkbox'));

      // Act
      await user.click(screen.getByRole('button', { name: 'Actions' }));
      await user.click(screen.getByRole('menuitem', { name: 'Compare' }));

      // Assert
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Compare parameter groups' }),
      ).toBeInTheDocument();
      expect(
        await screen.findByRole('columnheader', { name: 'default.postgres16' }),
      ).toBeInTheDocument();
      expect(screen.getByRole('columnheader', { name: 'lc-custom' })).toBeInTheDocument();
    });

    it('should not compare a DB parameter group with a DB cluster parameter group', async () => {
      const user = userEvent.setup();
      mockApi(compareRoutes());
      renderApp('/rds/parameter-groups');
      for (const checkbox of await screen.findAllByRole('checkbox', { name: 'Select lc-custom' })) {
        await user.click(checkbox);
      }

      await user.click(screen.getByRole('button', { name: 'Actions' }));

      expect(screen.getByRole('menuitem', { name: /^Compare/ })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
    });

    it('should show the parameters that differ, and all of them on request', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi(compareRoutes());
      renderApp(COMPARE_PATH);
      const table = await screen.findByRole('table', { name: 'Compared parameters' });

      // Assert
      const row = (await within(table).findByText('work_mem')).closest('tr') as HTMLElement;
      expect(within(row).getByText('8192')).toBeInTheDocument();
      expect(within(row).getByText('4096')).toBeInTheDocument();
      const missing = within(table).getByText('only_custom').closest('tr') as HTMLElement;
      expect(within(missing).getByText('Not in this group')).toBeInTheDocument();
      expect(within(table).queryByText('jit')).not.toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('checkbox', { name: 'Show only differences' }));

      // Assert
      expect(await within(table).findByText('jit')).toBeInTheDocument();
    });

    it('should name the group that no longer exists', async () => {
      const routes = compareRoutes();
      mockApi({
        ...routes,
        [`${INSTANCE_API}/lc-custom`]: {
          status: 404,
          body: errorBody('DBParameterGroupNotFound', 'Not found'),
        },
      });

      renderApp(COMPARE_PATH);

      expect(
        await screen.findByText('The parameter group lc-custom does not exist.'),
      ).toBeInTheDocument();
    });

    it('should ask for two groups when the address names none', async () => {
      mockApi(listRoutes());

      renderApp('/rds/parameter-groups/compare');

      expect(await screen.findByText('No parameter groups to compare')).toBeInTheDocument();
    });
  });

  describe('create', () => {
    it('should offer the families of the engine and create a cluster group for Aurora', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...listRoutes(),
        '/api/rds/engine-versions': { body: { versions: ENGINE_VERSIONS } },
        [`POST ${CLUSTER_API}`]: {
          status: 201,
          body: { parameterGroup: createParameterGroup('lc-new', { kind: 'cluster' }) },
        },
      });
      renderApp('/rds/parameter-groups/create');
      await user.type(
        await screen.findByRole('textbox', { name: 'Parameter group name' }),
        'lc-new',
      );
      await user.type(screen.getByRole('textbox', { name: 'Description' }), 'New group');
      expect(await screen.findByText('aurora-mysql5.7')).toBeInTheDocument();
      await user.click(
        (await openSelect(user, /^Parameter group family/)).getByRole('option', {
          name: 'aurora-mysql8.0',
        }),
      );
      await user.click(
        (await openSelect(user, /^Type/)).getByRole('option', {
          name: 'DB Cluster Parameter Group',
        }),
      );

      // Act
      await user.click(screen.getByRole('button', { name: 'Create' }));

      // Assert
      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'POST', CLUSTER_API)).toEqual([
          { name: 'lc-new', family: 'aurora-mysql8.0', description: 'New group' },
        ]),
      );
      expect(await screen.findByText('Successfully created lc-new.')).toBeInTheDocument();
    });

    it('should offer only the DB parameter group type for MySQL', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ '/api/rds/engine-versions': { body: { versions: ENGINE_VERSIONS } } });
      renderApp('/rds/parameter-groups/create');
      await screen.findByText('aurora-mysql5.7');

      // Act
      await user.click(
        (await openSelect(user, /^Engine type/)).getByRole('option', { name: 'MySQL Community' }),
      );

      // Assert
      expect(await screen.findByText('mysql8.0')).toBeInTheDocument();
      const types = await openSelect(user, /^Type/);
      expect(types.getAllByRole('option')).toHaveLength(1);
      expect(
        types.getByRole('option', { name: 'Selected DB Parameter Group' }),
      ).toBeInTheDocument();
    });

    it('should explain the name rule before sending anything', async () => {
      const user = userEvent.setup();
      const fetchMock = mockApi({
        '/api/rds/engine-versions': { body: { versions: ENGINE_VERSIONS } },
      });
      renderApp('/rds/parameter-groups/create');
      await user.type(await screen.findByRole('textbox', { name: 'Parameter group name' }), 'a--b');

      await user.click(screen.getByRole('button', { name: 'Create' }));

      expect(await screen.findByText(/must begin with a letter/)).toBeInTheDocument();
      expect(screen.getByText('Enter a description.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', INSTANCE_API)).toHaveLength(0);
    });
  });

  describe('details', () => {
    const groupApi = `${INSTANCE_API}/lc-custom`;

    function detailRoutes(group = createParameterGroup('lc-custom')) {
      return {
        [`${INSTANCE_API}/${encodeURIComponent(group.name)}`]: { body: { parameterGroup: group } },
        [`${INSTANCE_API}/${encodeURIComponent(group.name)}/parameters`]: {
          body: {
            parameters: [
              createParameter('work_mem'),
              createParameter('shared_buffers', { applyType: 'static' }),
              createParameter('rds.extensions', { isModifiable: false, value: null }),
            ],
          },
        },
      };
    }

    it('should show the group and its parameters', async () => {
      mockApi(detailRoutes());

      renderApp('/rds/parameter-groups/instance/lc-custom');

      expect(
        await screen.findByRole('heading', { level: 1, name: 'lc-custom' }),
      ).toBeInTheDocument();
      expect(screen.getByText('DB Parameter Group')).toBeInTheDocument();
      const table = await screen.findByRole('table', { name: 'Parameters' });
      expect(await within(table).findByText('work_mem')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /Parameters/ })).toHaveTextContent('(3)');
      expect(screen.getByRole('button', { name: 'Edit' })).toBeEnabled();
    });

    it('should show the tags of a custom group on their own tab', async () => {
      const user = userEvent.setup();
      const group = createParameterGroup('lc-custom');
      mockApi({
        ...detailRoutes(group),
        [`/api/rds/tags?resourceArn=${encodeURIComponent(group.arn)}`]: {
          body: { tags: [{ key: 'team', value: 'data' }] },
        },
      });
      renderApp('/rds/parameter-groups/instance/lc-custom');

      await user.click(await screen.findByRole('tab', { name: 'Tags' }));

      expect(await screen.findByText('team')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Manage tags' })).toBeInTheDocument();
    });

    it('should reset the selected parameters', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({ ...detailRoutes(), [`POST ${groupApi}/reset`]: { status: 204 } });
      renderApp('/rds/parameter-groups/instance/lc-custom');
      await user.click(await screen.findByRole('checkbox', { name: 'Select work_mem' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Reset' }));
      const dialog = screen.getByRole('dialog', { name: 'Reset parameters' });
      await user.click(within(dialog).getByRole('button', { name: 'Reset' }));

      // Assert
      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'POST', `${groupApi}/reset`)).toEqual([
          { parameterNames: ['work_mem'] },
        ]),
      );
    });

    it('should disable the changes the emulator refuses on a default group', async () => {
      mockApi(detailRoutes(createParameterGroup('default.postgres16')));

      renderApp('/rds/parameter-groups/instance/default.postgres16');

      expect(
        await screen.findByRole('heading', { level: 1, name: 'default.postgres16' }),
      ).toBeInTheDocument();
      for (const action of ['Delete', 'Copy', 'Edit']) {
        expect(screen.getByRole('button', { name: action })).toBeDisabled();
      }
      expect(screen.getByText(/Default parameter groups can't be modified/)).toBeInTheDocument();
      // RDS keeps no tags for a default group
      expect(screen.queryByRole('tab', { name: 'Tags' })).not.toBeInTheDocument();
    });

    it('should copy the group and open the copy', async () => {
      // Arrange
      const user = userEvent.setup();
      const copy = createParameterGroup('lc-copy');
      const fetchMock = mockApi({
        ...detailRoutes(),
        ...detailRoutes(copy),
        [`POST ${groupApi}/copy`]: { status: 201, body: { parameterGroup: copy } },
      });
      renderApp('/rds/parameter-groups/instance/lc-custom');
      await user.click(await screen.findByRole('button', { name: 'Copy' }));
      const dialog = screen.getByRole('dialog', { name: 'Copy parameter group' });
      await user.type(
        within(dialog).getByRole('textbox', { name: 'New parameter group name' }),
        'lc-copy',
      );
      await user.type(within(dialog).getByRole('textbox', { name: 'Description' }), 'Copy');

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Copy' }));

      // Assert
      expect(await screen.findByRole('heading', { level: 1, name: 'lc-copy' })).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', `${groupApi}/copy`)).toEqual([
        { name: 'lc-copy', description: 'Copy' },
      ]);
    });

    it('should say when the group does not exist', async () => {
      mockApi({
        [`${INSTANCE_API}/lc-gone`]: {
          status: 404,
          body: errorBody('DBParameterGroupNotFoundFault', 'Not found.'),
        },
        [`${INSTANCE_API}/lc-gone/parameters`]: { status: 404, body: errorBody('x', 'y') },
      });

      renderApp('/rds/parameter-groups/instance/lc-gone');

      expect(await screen.findByText('Parameter group not found')).toBeInTheDocument();
    });
  });

  describe('edit', () => {
    const groupApi = `${CLUSTER_API}/lc-cluster`;

    function editRoutes() {
      return {
        [groupApi]: {
          body: { parameterGroup: createParameterGroup('lc-cluster', { kind: 'cluster' }) },
        },
        [`${groupApi}/parameters`]: {
          body: {
            parameters: [
              createParameter('work_mem'),
              createParameter('shared_buffers', { applyType: 'static', value: '1000' }),
              createParameter('rds.extensions', { isModifiable: false, value: 'pg_stat' }),
            ],
          },
        },
        [`PATCH ${groupApi}/parameters`]: { status: 204 },
      };
    }

    it('should send only the changed values with the apply method of their type', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(editRoutes());
      renderApp('/rds/parameter-groups/cluster/lc-cluster/edit');
      const workMem = await screen.findByRole('textbox', { name: 'Value of work_mem' });
      expect(screen.queryByRole('textbox', { name: 'Value of rds.extensions' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
      await user.clear(workMem);
      await user.type(workMem, '8192');
      const sharedBuffers = screen.getByRole('textbox', { name: 'Value of shared_buffers' });
      await user.clear(sharedBuffers);
      await user.type(sharedBuffers, '2000');

      // Act
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'PATCH', `${groupApi}/parameters`)).toEqual([
          {
            parameters: [
              { name: 'work_mem', value: '8192', applyMethod: 'immediate' },
              { name: 'shared_buffers', value: '2000', applyMethod: 'pending-reboot' },
            ],
          },
        ]),
      );
      expect(await screen.findByText('Successfully modified lc-cluster.')).toBeInTheDocument();
    });

    it('should refuse a value outside the allowed values', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(editRoutes());
      renderApp('/rds/parameter-groups/cluster/lc-cluster/edit');
      const workMem = await screen.findByRole('textbox', { name: 'Value of work_mem' });
      await user.clear(workMem);
      await user.type(workMem, '10');

      // Act
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findAllByText(/Enter a value from 64 to 2147483647\./)).not.toHaveLength(
        0,
      );
      expect(getRequestBodies(fetchMock, 'PATCH', `${groupApi}/parameters`)).toHaveLength(0);
    });
  });
});
