import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, expectErrorInDialog } from '../../../test/test-utils';
import { createProperties } from '../properties/properties-test-data';
import { LocationProbe, renderSettingsRoute } from '../properties/render-settings-route';
import { type BucketConfigurationKind, s3Paths } from '../s3-paths';
import { bucketRoute, mockS3Api, type MockRoute } from '../s3-test-utils';
import { InventoryConfigurationPage } from './inventory/InventoryConfigurationPage';
import { EditTransitionSizePage } from './lifecycle/EditTransitionSizePage';
import { LifecycleRulePage } from './lifecycle/LifecycleRulePage';
import {
  createLifecycleRule,
  createManagement,
  createReplicationRule,
  MANAGEMENT_ROUTE,
} from './management-test-data';
import type { BucketManagement, InventoryConfiguration, LifecycleRule } from './management-types';
import { ReplicationRulePage } from './replication/ReplicationRulePage';

const BUCKET_API = '/api/s3/buckets/demo';
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const ROLE_ARN = 'arn:aws:iam::000000000000:role/replicate';

function mockManagement(
  management: Partial<BucketManagement>,
  routes: Record<string, MockRoute> = {},
) {
  return mockS3Api({
    ...bucketRoute('demo'),
    [MANAGEMENT_ROUTE]: { body: createManagement(management) },
    [`GET ${BUCKET_API}/properties`]: { body: createProperties() },
    'GET /api/s3/replication/service-roles': { body: { roles: [] } },
    'GET /api/kms/keys': { body: { keys: [] } },
    ...routes,
  });
}

function renderPage(kind: BucketConfigurationKind, page: ReactElement, name?: string) {
  const path = name
    ? s3Paths.editConfiguration('demo', kind, name)
    : s3Paths.createConfiguration('demo', kind);
  return renderSettingsRoute(path, [
    { path: s3Paths.createConfigurationPattern(kind), element: page },
    { path: s3Paths.editConfigurationPattern(kind), element: page },
    { path: s3Paths.bucketPattern, element: <LocationProbe /> },
  ]);
}

describe('bucket management pages', () => {
  describe('LifecycleRulePage', () => {
    it('should create a rule once its actions are complete', async () => {
      // Arrange
      const user = userEvent.setup();
      const route = `POST ${BUCKET_API}/lifecycle-rules`;
      const api = mockManagement({}, { [route]: { status: HTTP_CREATED, body: { name: 'x' } } });
      renderPage('lifecycle', <LifecycleRulePage />);
      await user.type(
        await screen.findByRole('textbox', { name: 'Lifecycle rule name' }),
        'tidy up',
      );
      await user.type(screen.getByRole('textbox', { name: 'Prefix' }), 'tmp/');

      // Act
      await user.click(screen.getByRole('button', { name: 'Create rule' }));
      const actionsError = await screen.findByText('Choose at least one lifecycle rule action.');
      await user.click(
        screen.getByRole('checkbox', { name: 'Expire current versions of objects' }),
      );
      await user.type(screen.getByRole('textbox', { name: 'Days after object creation' }), '7');
      expect(screen.getByText('Day 7')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Create rule' }));

      // Assert
      expect(actionsError).toBeDefined();
      expect(
        await screen.findByText('Successfully created lifecycle rule "tidy up".'),
      ).toBeInTheDocument();
      // The flash shows before the navigation renders the next page
      await waitFor(() =>
        expect(screen.getByTestId('location')).toHaveTextContent('/s3/buckets/demo?tab=management'),
      );
      expect(api.requestsTo(route)[0]?.body).toEqual({
        name: 'tidy up',
        enabled: true,
        filter: { prefix: 'tmp/', tags: {}, minObjectSize: null, maxObjectSize: null },
        transitions: [],
        expirationDays: 7,
        deletesExpiredDeleteMarkers: false,
        noncurrentTransitions: [],
        noncurrentExpiration: null,
        abortIncompleteUploadsDays: null,
      });
    });

    it('should keep what was entered when the rule was changed elsewhere', async () => {
      // Arrange
      const user = userEvent.setup();
      const route = `PUT ${BUCKET_API}/lifecycle-rules/old%20logs`;
      const opened = createLifecycleRule();
      const changed = createLifecycleRule({ enabled: false, expirationDays: 30 });
      const toManagement = (rule: LifecycleRule) =>
        createManagement({
          lifecycle: {
            status: 'ok',
            value: { transitionMinimumSize: 'all_storage_classes_128K', rules: [rule] },
          },
        });
      const api = mockManagement(
        {},
        changedElsewhere({
          read: MANAGEMENT_ROUTE,
          save: route,
          before: toManagement(opened),
          after: toManagement(changed),
        }),
      );
      renderPage('lifecycle', <LifecycleRulePage />, 'old logs');

      // Act
      const prefix = await screen.findByRole('textbox', { name: 'Prefix' });
      await user.type(prefix, 'web/');
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      const alertText = await screen.findByText(
        'The lifecycle rule changed since you opened this page',
      );
      const keptValue = (prefix as HTMLInputElement).value;
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(alertText).toBeDefined();
      expect(keptValue).toBe('logs/web/');
      expect(await screen.findByTestId('location')).toBeInTheDocument();
      expect(api.requestsTo(route).map((request) => request.body)).toMatchObject([
        { filter: { prefix: 'logs/web/' }, expirationDays: 365, loaded: opened },
        { filter: { prefix: 'logs/web/' }, expirationDays: 365, loaded: changed },
      ]);
    });

    it('should not offer a form for a rule that acts on a fixed date', async () => {
      mockManagement({
        lifecycle: {
          status: 'ok',
          value: {
            transitionMinimumSize: 'all_storage_classes_128K',
            rules: [createLifecycleRule({ usesDates: true })],
          },
        },
      });
      renderPage('lifecycle', <LifecycleRulePage />, 'old logs');

      expect(await screen.findByText("This rule can't be edited here")).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
    });
  });

  it('should ask for a lifecycle rule before the default minimum size for transitions', async () => {
    const route = `PUT ${BUCKET_API}/transition-minimum-size`;
    const api = mockManagement({}, { [route]: { status: HTTP_NO_CONTENT } });

    renderSettingsRoute(s3Paths.editSetting('demo', 'transitionsize'), [
      { path: s3Paths.editSettingPattern('transitionsize'), element: <EditTransitionSizePage /> },
    ]);

    expect(await screen.findByText('No lifecycle rules')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Create lifecycle rule' })).toHaveAttribute(
      'href',
      s3Paths.createConfiguration('demo', 'lifecycle'),
    );
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
    expect(api.requestsTo(route)).toHaveLength(0);
  });

  it('should change the default minimum size for transitions', async () => {
    const user = userEvent.setup();
    const route = `PUT ${BUCKET_API}/transition-minimum-size`;
    const api = mockManagement(
      {
        lifecycle: {
          status: 'ok',
          value: {
            transitionMinimumSize: 'all_storage_classes_128K',
            rules: [createLifecycleRule()],
          },
        },
      },
      { [route]: { status: HTTP_NO_CONTENT } },
    );
    renderSettingsRoute(s3Paths.editSetting('demo', 'transitionsize'), [
      { path: s3Paths.editSettingPattern('transitionsize'), element: <EditTransitionSizePage /> },
      { path: s3Paths.bucketPattern, element: <LocationProbe /> },
    ]);

    await user.click(await screen.findByRole('radio', { name: 'Varies by storage class' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByTestId('location')).toBeInTheDocument();
    expect(api.requestsTo(route)[0]?.body).toEqual({
      transitionMinimumSize: 'varies_by_storage_class',
    });
  });

  describe('ReplicationRulePage', () => {
    it('should create a rule with a new role and offer to version the destination', async () => {
      // Arrange
      const user = userEvent.setup();
      const route = `POST ${BUCKET_API}/replication-rules`;
      const versioningRoute = 'PUT /api/s3/buckets/replicas/versioning';
      const api = mockManagement(
        {},
        {
          'GET /api/s3/buckets/replicas/properties': {
            body: createProperties({
              versioning: { status: 'ok', value: { status: 'Disabled', mfaDelete: 'Disabled' } },
            }),
          },
          [versioningRoute]: { status: HTTP_NO_CONTENT },
          [route]: { status: HTTP_CREATED, body: { name: 'copy' } },
        },
      );
      renderPage('replication', <ReplicationRulePage />);
      await user.type(
        await screen.findByRole('textbox', { name: 'Replication rule name' }),
        'copy',
      );
      await user.click(screen.getByRole('radio', { name: 'Apply to all objects in the bucket' }));
      await user.type(screen.getByRole('textbox', { name: 'Destination bucket' }), 's3://replicas');

      // Act
      await user.click(await screen.findByRole('button', { name: 'Enable Bucket Versioning' }));
      await user.click(
        within(await screen.findByRole('dialog')).getByRole('button', { name: 'Enable' }),
      );
      await user.click(screen.getByRole('checkbox', { name: 'Replication Time Control (RTC)' }));
      await user.click(screen.getByRole('button', { name: 'Save' }));

      // Assert
      expect(
        await screen.findByText('Successfully created replication rule "copy".'),
      ).toBeInTheDocument();
      expect(api.requestsTo(versioningRoute)).toHaveLength(1);
      expect(api.requestsTo(route)[0]?.body).toEqual({
        rule: {
          ...createReplicationRule({ name: 'copy', deleteMarkers: false }),
          replicationTimeControl: true,
          metrics: true,
        },
        role: { mode: 'new', roleName: expect.stringMatching(/^s3-replication-role_/) },
        loaded: { roleArn: '' },
      });
    });

    it('should show in its dialog why versioning could not be enabled', async () => {
      // Arrange
      const user = userEvent.setup();
      mockManagement(
        {},
        {
          'GET /api/s3/buckets/replicas/properties': {
            body: createProperties({
              versioning: { status: 'ok', value: { status: 'Disabled', mfaDelete: 'Disabled' } },
            }),
          },
          'PUT /api/s3/buckets/replicas/versioning': {
            status: 403,
            body: errorBody('AccessDenied', 'Access denied.'),
          },
        },
      );
      renderPage('replication', <ReplicationRulePage />);
      await user.click(
        await screen.findByRole('radio', { name: 'Apply to all objects in the bucket' }),
      );
      await user.type(screen.getByRole('textbox', { name: 'Destination bucket' }), 's3://replicas');

      // Act
      await user.click(await screen.findByRole('button', { name: 'Enable Bucket Versioning' }));
      const dialog = await screen.findByRole('dialog');
      await user.click(within(dialog).getByRole('button', { name: 'Enable' }));

      // Assert
      await expectErrorInDialog('Enable Bucket Versioning', {
        header: 'Failed to enable Bucket Versioning',
        message: 'Access denied.',
      });
    });

    it('should keep the role and refuse a priority another rule has', async () => {
      const user = userEvent.setup();
      const route = `PUT ${BUCKET_API}/replication-rules/two`;
      const api = mockManagement(
        {
          replication: {
            status: 'ok',
            value: {
              roleArn: ROLE_ARN,
              rules: [createReplicationRule(), createReplicationRule({ name: 'two', priority: 1 })],
            },
          },
        },
        {
          'GET /api/s3/buckets/replicas/properties': { body: createProperties() },
          [route]: { status: HTTP_NO_CONTENT },
        },
      );
      renderPage('replication', <ReplicationRulePage />, 'two');
      const priority = await screen.findByRole('textbox', { name: 'Priority' });

      await user.clear(priority);
      await user.type(priority, '0');
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      expect(await screen.findByText('Another rule has this priority.')).toBeInTheDocument();
      await user.type(priority, '5');
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      expect(
        await screen.findByText('Successfully edited replication rule "two".'),
      ).toBeInTheDocument();
      expect(api.requestsTo(route)[0]?.body).toMatchObject({
        rule: { name: 'two', priority: 5 },
        role: { mode: 'existing', roleArn: ROLE_ARN },
        loaded: { roleArn: ROLE_ARN, rule: createReplicationRule({ name: 'two', priority: 1 }) },
      });
    });

    it('should keep what was entered when the rule was changed elsewhere', async () => {
      // Arrange
      const user = userEvent.setup();
      const route = `PUT ${BUCKET_API}/replication-rules/copy%20all`;
      const opened = { roleArn: ROLE_ARN, rules: [createReplicationRule()] };
      const changed = { roleArn: `${ROLE_ARN}-2`, rules: [createReplicationRule({ priority: 7 })] };
      const api = mockManagement(
        {},
        {
          'GET /api/s3/buckets/replicas/properties': { body: createProperties() },
          ...changedElsewhere({
            read: MANAGEMENT_ROUTE,
            save: route,
            before: createManagement({ replication: { status: 'ok', value: opened } }),
            after: createManagement({ replication: { status: 'ok', value: changed } }),
          }),
        },
      );
      renderPage('replication', <ReplicationRulePage />, 'copy all');

      // Act
      const priority = await screen.findByRole('textbox', { name: 'Priority' });
      await user.type(priority, '5');
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      const alertText = await screen.findByText(
        'The replication rule or its IAM role changed since you opened this page',
      );
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(alertText).toBeDefined();
      expect(await screen.findByTestId('location')).toBeInTheDocument();
      expect(api.requestsTo(route).map((request) => request.body)).toMatchObject([
        { rule: { priority: 5 }, loaded: { roleArn: ROLE_ARN, rule: opened.rules[0] } },
        { rule: { priority: 5 }, loaded: { roleArn: `${ROLE_ARN}-2`, rule: changed.rules[0] } },
      ]);
    });
  });

  it('should create an inventory configuration with the chosen fields', async () => {
    const user = userEvent.setup();
    const route = `PUT ${BUCKET_API}/inventory-configurations`;
    const api = mockManagement({}, { [route]: { status: HTTP_NO_CONTENT } });
    renderPage('inventory', <InventoryConfigurationPage />);
    await user.type(
      await screen.findByRole('textbox', { name: 'Inventory configuration name' }),
      'weekly',
    );

    await user.click(screen.getByRole('button', { name: 'Create' }));
    expect(await screen.findByText(/Enter a destination such as/)).toBeInTheDocument();
    await user.type(
      screen.getByRole('textbox', { name: 'Destination' }),
      's3://reports/inventory/',
    );
    await user.click(screen.getByRole('radio', { name: 'Weekly' }));
    await user.click(screen.getByRole('checkbox', { name: /^ETag/ }));
    await user.click(screen.getByRole('button', { name: 'Create' }));

    expect(
      await screen.findByText('Successfully created inventory configuration "weekly".'),
    ).toBeInTheDocument();
    expect(api.requestsTo(route)[0]?.body).toEqual({
      name: 'weekly',
      enabled: true,
      prefix: '',
      includesAllVersions: false,
      destinationBucket: 'reports',
      destinationPrefix: 'inventory',
      frequency: 'Weekly',
      format: 'CSV',
      encryption: null,
      optionalFields: ['ETag'],
      loaded: null,
    });
  });

  it('should keep what was entered when the inventory was changed elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const route = `PUT ${BUCKET_API}/inventory-configurations`;
    const opened: InventoryConfiguration = {
      name: 'weekly',
      enabled: true,
      prefix: '',
      includesAllVersions: false,
      destinationBucket: 'reports',
      destinationPrefix: 'inventory',
      frequency: 'Weekly',
      format: 'CSV',
      encryption: null,
      optionalFields: ['Size', 'LifecycleExpirationDate'],
    };
    const changed: InventoryConfiguration = { ...opened, frequency: 'Daily' };
    const api = mockManagement(
      {},
      changedElsewhere({
        read: MANAGEMENT_ROUTE,
        save: route,
        before: createManagement({ inventory: { status: 'ok', value: [opened] } }),
        after: createManagement({ inventory: { status: 'ok', value: [changed] } }),
      }),
    );
    renderPage('inventory', <InventoryConfigurationPage />, 'weekly');

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Disable' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    const alertText = await screen.findByText(
      'The inventory configuration changed since you opened this page',
    );
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(alertText).toBeDefined();
    expect(await screen.findByTestId('location')).toBeInTheDocument();
    expect(api.requestsTo(route).map((request) => request.body)).toEqual([
      { ...opened, enabled: false, loaded: opened },
      { ...opened, enabled: false, loaded: changed },
    ]);
  });
});
