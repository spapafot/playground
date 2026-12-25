import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  API,
  createCluster,
  createInstance,
  createIntegration,
  openSelect,
  TARGET_ARN,
} from './connections-test-data';

const INTEGRATION_API = `${API.integrations}/lc-int`;

describe('Zero-ETL integrations', () => {
  describe('list', () => {
    it('should show the captured page with its empty table', async () => {
      // Arrange
      mockApi({ [API.integrations]: { body: { integrations: [] } } });

      // Act
      renderApp('/rds/zero-etl');

      // Assert
      expect(await screen.findByText('No integrations')).toBeInTheDocument();
      expect(
        screen.getByText(
          'The zero-ETL integration requires the source database and the target data warehouse to be configured correctly.',
        ),
      ).toBeInTheDocument();
      expect(screen.getByText('What is a zero-ETL integration?')).toBeInTheDocument();
      expect(screen.getByText('Your account has the following integrations.')).toBeInTheDocument();
      for (const header of [
        'Integration name',
        'Status',
        'Creation date',
        'Source ARN',
        'Destination AWS account',
        'Destination type',
        'Destination ARN',
      ]) {
        expect(screen.getByRole('columnheader', { name: new RegExp(header) })).toBeInTheDocument();
      }
      expect(screen.getByPlaceholderText('Filter integrations')).toBeInTheDocument();
    });

    it('should turn Delete on when the selected integration becomes active', async () => {
      // Arrange: the row is selected while the integration is being created
      const user = userEvent.setup();
      let status = 'creating';
      mockApi({
        [API.integrations]: () => ({
          body: { integrations: [createIntegration('lc-new', { status })] },
        }),
      });
      renderApp('/rds/zero-etl');
      await user.click(await screen.findByRole('radio', { name: /lc-new/ }));
      expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();

      // Act
      status = 'active';
      await user.click(screen.getByRole('button', { name: /^Refresh/ }));

      // Assert
      await waitFor(() => expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled());
    });

    it('should count the integrations and keep Delete off while one is creating', async () => {
      const user = userEvent.setup();
      mockApi({
        [API.integrations]: {
          body: {
            integrations: [
              createIntegration('lc-int'),
              createIntegration('lc-new', { status: 'creating' }),
            ],
          },
        },
      });
      renderApp('/rds/zero-etl');
      await screen.findByRole('link', { name: 'lc-new' });

      await user.click(screen.getByRole('radio', { name: 'Select lc-new' }));

      expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Modify' })).toBeDisabled();
      expect(screen.getAllByText('Amazon Redshift Serverless')).toHaveLength(2);
      await user.click(screen.getByRole('radio', { name: 'Select lc-int' }));
      expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled();
    });
  });

  describe('create', () => {
    it('should create an integration from an Aurora cluster to a target ARN', async () => {
      // Arrange
      const user = userEvent.setup();
      const cluster = createCluster('lc-apg');
      const fetchMock = mockApi({
        [API.instances]: {
          body: {
            instances: [
              createInstance('lc-maria', { engine: 'mariadb' }),
              createInstance('lc-my', { engine: 'mysql' }),
            ],
          },
        },
        [API.clusters]: { body: { clusters: [cluster] } },
        [`POST ${API.integrations}`]: {
          status: 201,
          body: { integration: createIntegration('lc-int') },
        },
        [API.integrations]: { body: { integrations: [createIntegration('lc-int')] } },
      });
      renderApp('/rds/zero-etl/create');
      await user.type(await screen.findByRole('textbox', { name: /Integration name/ }), 'lc-int');
      const sources = await openSelect(user, /Source database/);
      expect(sources.queryByRole('option', { name: /lc-maria/ })).not.toBeInTheDocument();
      await user.click(sources.getByRole('option', { name: /lc-apg/ }));
      await user.type(
        screen.getByRole('textbox', { name: /Target data warehouse ARN/ }),
        TARGET_ARN,
      );

      // Act
      await user.click(screen.getByRole('button', { name: 'Create zero-ETL integration' }));

      // Assert
      expect(
        await screen.findByText(/Successfully created zero-ETL integration lc-int\./),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', API.integrations)).toEqual([
        { name: 'lc-int', sourceArn: cluster.arn, targetArn: TARGET_ARN, tags: [] },
      ]);
    });

    it('should refuse a target that is not an ARN', async () => {
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [API.instances]: { body: { instances: [] } },
        [API.clusters]: { body: { clusters: [createCluster('lc-apg')] } },
      });
      renderApp('/rds/zero-etl/create');
      await user.type(await screen.findByRole('textbox', { name: /Integration name/ }), 'lc-int');
      await user.type(
        screen.getByRole('textbox', { name: /Target data warehouse ARN/ }),
        'redshift',
      );

      await user.click(screen.getByRole('button', { name: 'Create zero-ETL integration' }));

      expect(await screen.findByText('Choose a source database.')).toBeInTheDocument();
      expect(screen.getByText(/Enter the ARN of the target data warehouse/)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', API.integrations)).toHaveLength(0);
    });
  });

  describe('details, modify and delete', () => {
    it('should show the details with the destination account and type', async () => {
      mockApi({
        [INTEGRATION_API]: {
          body: { integration: createIntegration('lc-int', { dataFilter: 'include: appdb.*.*' }) },
        },
      });

      renderApp('/rds/zero-etl/lc-int');

      expect(await screen.findByRole('heading', { name: 'lc-int', level: 1 })).toBeInTheDocument();
      expect(screen.getByText('include: appdb.*.*')).toBeInTheDocument();
      expect(within(screen.getByRole('main')).getByText('000000000000')).toBeInTheDocument();
      expect(screen.getByText('Amazon Redshift Serverless')).toBeInTheDocument();
    });

    it('should send only the changed description', async () => {
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [INTEGRATION_API]: { body: { integration: createIntegration('lc-int') } },
        [`PATCH ${INTEGRATION_API}`]: {
          body: { integration: createIntegration('lc-int', { description: 'Orders' }) },
        },
      });
      renderApp('/rds/zero-etl/lc-int/edit');
      await user.type(
        await screen.findByRole('textbox', { name: /Integration description/ }),
        'Orders',
      );

      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      expect(
        await screen.findByText('Successfully modified zero-ETL integration lc-int.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', INTEGRATION_API)).toEqual([
        { description: 'Orders' },
      ]);
    });

    it('should show the stored filter before a second save replaces it', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(
        changedElsewhere({
          read: INTEGRATION_API,
          save: `PATCH ${INTEGRATION_API}`,
          before: { integration: createIntegration('lc-int', { dataFilter: null }) },
          after: { integration: createIntegration('lc-int', { dataFilter: 'include: other.*.*' }) },
          saved: { body: { integration: createIntegration('lc-int') } },
        }),
      );
      renderApp('/rds/zero-etl/lc-int/edit');
      await user.type(
        await screen.findByRole('textbox', { name: /Data filtering options/ }),
        'include: mine.*.*',
      );

      // Act
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      const alert = await screen.findByText('Data filtering options: include: other.*.*');
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(alert).toBeInTheDocument();
      expect(
        await screen.findByText('Successfully modified zero-ETL integration lc-int.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', INTEGRATION_API)).toEqual([
        { dataFilter: 'include: mine.*.*', loaded: { dataFilter: null } },
        { dataFilter: 'include: mine.*.*', loaded: { dataFilter: 'include: other.*.*' } },
      ]);
    });

    it('should delete after typing confirm', async () => {
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [INTEGRATION_API]: { body: { integration: createIntegration('lc-int') } },
        [`DELETE ${INTEGRATION_API}`]: { status: 204 },
        [API.integrations]: { body: { integrations: [] } },
      });
      renderApp('/rds/zero-etl/lc-int');
      await user.click(await screen.findByRole('button', { name: 'Delete' }));
      const dialog = screen.getByRole('dialog', { name: 'Delete zero-ETL integration?' });

      await user.type(within(dialog).getByRole('textbox'), 'confirm');
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      expect(
        await screen.findByText('Successfully deleted zero-ETL integration lc-int.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'DELETE', INTEGRATION_API)).toHaveLength(1);
    });
  });
});
