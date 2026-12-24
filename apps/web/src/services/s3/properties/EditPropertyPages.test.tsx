import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { s3Paths, type BucketSettingId } from '../s3-paths';
import { bucketRoute, mockS3Api, type MockRoute } from '../s3-test-utils';
import type { AccessLogging, BucketProperties, DefaultRetention, StaticWebsite } from '../s3-types';
import { ArchiveConfigurationPage } from './ArchiveConfigurationPage';
import { EditAccessLoggingPage } from './EditAccessLoggingPage';
import { EditEncryptionPage } from './EditEncryptionPage';
import { EditObjectLockPage } from './EditObjectLockPage';
import { EditTransferAccelerationPage } from './EditTransferAccelerationPage';
import { EditWebsitePage } from './EditWebsitePage';
import { createProperties, PROPERTIES_ROUTE } from './properties-test-data';
import { LocationProbe, renderSettingsRoute } from './render-settings-route';

const BUCKET_API = '/api/s3/buckets/demo';
const HTTP_NO_CONTENT = 204;

function mockProperties(
  overrides: Partial<BucketProperties>,
  routes: Record<string, MockRoute> = {},
) {
  return mockS3Api({
    ...bucketRoute('demo'),
    [PROPERTIES_ROUTE]: { body: createProperties(overrides) },
    'GET /api/kms/keys': { body: { keys: [] } },
    ...routes,
  });
}

function renderEditPage(settingId: BucketSettingId, page: ReactElement) {
  return renderSettingsRoute(s3Paths.editSetting('demo', settingId), [
    { path: s3Paths.editSettingPattern(settingId), element: page },
    { path: s3Paths.bucketPattern, element: <LocationProbe /> },
  ]);
}

describe('bucket property edit pages', () => {
  describe('EditTransferAccelerationPage', () => {
    it('should save the switch and return to the Properties tab', async () => {
      // Arrange
      const user = userEvent.setup();
      const route = `PUT ${BUCKET_API}/transfer-acceleration`;
      const api = mockProperties({}, { [route]: { status: HTTP_NO_CONTENT } });
      renderEditPage('acceleration', <EditTransferAccelerationPage />);

      // Act
      await user.click(await screen.findByRole('radio', { name: 'Enable' }));
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(
        await screen.findByText('Successfully edited Transfer acceleration.'),
      ).toBeInTheDocument();
      // The flash shows before the navigation renders the next page
      await waitFor(() =>
        expect(screen.getByTestId('location')).toHaveTextContent('/s3/buckets/demo?tab=properties'),
      );
      expect(api.requestsTo(route)[0]?.body).toEqual({ enabled: true });
    });

    it('should send nothing when nothing was changed', async () => {
      const user = userEvent.setup();
      const route = `PUT ${BUCKET_API}/transfer-acceleration`;
      const api = mockProperties({}, { [route]: { status: HTTP_NO_CONTENT } });
      renderEditPage('acceleration', <EditTransferAccelerationPage />);

      await user.click(await screen.findByRole('button', { name: 'Save changes' }));

      expect(await screen.findByTestId('location')).toBeInTheDocument();
      expect(api.requestsTo(route)).toHaveLength(0);
    });
  });

  describe('EditEncryptionPage', () => {
    const route = `PUT ${BUCKET_API}/encryption`;

    it('should ask for a key before it saves SSE-KMS', async () => {
      // Arrange
      const user = userEvent.setup();
      const api = mockProperties({}, { [route]: { status: HTTP_NO_CONTENT } });
      renderEditPage('encryption', <EditEncryptionPage />);
      await user.click(await screen.findByRole('radio', { name: /\(SSE-KMS\)/ }));
      const keyInput = screen.getByRole('combobox', { name: 'AWS KMS key' });

      // Act
      await user.clear(keyInput);
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      const errorText = await screen.findByText('Choose an AWS KMS key.');
      await user.type(keyInput, 'alias/photos');
      await user.click(screen.getByRole('radio', { name: 'Enable' }));
      await user.click(screen.getByRole('checkbox', { name: /SSE-C/ }));
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(errorText).toBeDefined();
      expect(
        await screen.findByText('Successfully edited default encryption.'),
      ).toBeInTheDocument();
      expect(api.requestsTo(route).map((request) => request.body)).toEqual([
        {
          type: 'aws:kms',
          kmsKeyId: 'alias/photos',
          bucketKeyEnabled: true,
          isSseCBlocked: false,
        },
      ]);
    });

    it('should leave the key and the bucket key out where they do not apply', async () => {
      // Arrange
      const user = userEvent.setup();
      const api = mockProperties(
        {
          encryption: {
            status: 'ok',
            value: {
              type: 'aws:kms',
              kmsKeyId: 'alias/photos',
              bucketKeyEnabled: true,
              isSseCBlocked: true,
            },
          },
        },
        { [route]: { status: HTTP_NO_CONTENT } },
      );
      renderEditPage('encryption', <EditEncryptionPage />);

      // Act
      await user.click(await screen.findByRole('radio', { name: /\(DSSE-KMS\)/ }));
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByTestId('location')).toBeInTheDocument();
      expect(api.requestsTo(route)[0]?.body).toEqual({
        type: 'aws:kms:dsse',
        kmsKeyId: 'alias/photos',
        bucketKeyEnabled: false,
      });
    });

    it('should send only the bucket key when only that was changed', async () => {
      // Arrange
      const user = userEvent.setup();
      const api = mockProperties(
        {
          encryption: {
            status: 'ok',
            value: {
              type: 'aws:kms',
              kmsKeyId: null,
              bucketKeyEnabled: true,
              isSseCBlocked: true,
            },
          },
        },
        { [route]: { status: HTTP_NO_CONTENT } },
      );
      renderEditPage('encryption', <EditEncryptionPage />);

      // Act
      await user.click(await screen.findByRole('radio', { name: 'Disable' }));
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByTestId('location')).toBeInTheDocument();
      expect(api.requestsTo(route).map((request) => request.body)).toEqual([
        { bucketKeyEnabled: false },
      ]);
    });
  });

  describe('EditObjectLockPage', () => {
    const route = `PUT ${BUCKET_API}/object-lock`;

    it('should need the acknowledgement to enable Object Lock', async () => {
      // Arrange
      const user = userEvent.setup();
      const api = mockProperties({}, { [route]: { status: HTTP_NO_CONTENT } });
      renderEditPage('objectlock', <EditObjectLockPage />);
      const acknowledgement = await screen.findByRole('checkbox', { name: /^I acknowledge/ });
      const saveButton = screen.getByRole('button', { name: 'Save changes' });
      const wasDisabled = saveButton.hasAttribute('disabled');

      // Act
      await user.click(acknowledgement);
      await user.click(screen.getByRole('radio', { name: 'Enable' }));
      await user.click(saveButton);
      const errorText = await screen.findByText('Enter a whole number above 0.');
      await user.type(screen.getByRole('spinbutton', { name: 'Default retention period' }), '30');
      await user.click(saveButton);

      // Assert
      expect(wasDisabled).toBe(true);
      expect(errorText).toBeDefined();
      expect(await screen.findByTestId('location')).toBeInTheDocument();
      expect(api.requestsTo(route).map((request) => request.body)).toEqual([
        { defaultRetention: { mode: 'GOVERNANCE', period: 30, unit: 'days' }, loaded: null },
      ]);
    });

    it('should keep the entered period when the retention was changed elsewhere', async () => {
      // Arrange
      const user = userEvent.setup();
      const retention: DefaultRetention = { mode: 'GOVERNANCE', period: 30, unit: 'days' };
      const newRetention: DefaultRetention = { ...retention, period: 365 };
      const toProperties = (defaultRetention: DefaultRetention) =>
        createProperties({
          objectLock: { status: 'ok', value: { enabled: true, defaultRetention } },
        });
      const api = mockS3Api({
        ...bucketRoute('demo'),
        ...changedElsewhere({
          read: PROPERTIES_ROUTE,
          save: route,
          before: toProperties(retention),
          after: toProperties(newRetention),
        }),
      });
      renderEditPage('objectlock', <EditObjectLockPage />);

      // Act
      const period = await screen.findByRole('spinbutton', { name: 'Default retention period' });
      await user.clear(period);
      await user.type(period, '31');
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      const alertText = await screen.findByText(
        'The default retention changed since you opened this page',
      );
      const keptValue = (period as HTMLInputElement).value;
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(alertText).toBeDefined();
      expect(keptValue).toBe('31');
      expect(await screen.findByTestId('location')).toBeInTheDocument();
      const input = { ...retention, period: 31 };
      expect(api.requestsTo(route).map((request) => request.body)).toEqual([
        { defaultRetention: input, loaded: retention },
        { defaultRetention: input, loaded: newRetention },
      ]);
    });

    it('should refuse a retention period over 100 years or 36,500 days', async () => {
      // Arrange
      const user = userEvent.setup();
      const api = mockProperties({}, { [route]: { status: HTTP_NO_CONTENT } });
      renderEditPage('objectlock', <EditObjectLockPage />);
      await user.click(await screen.findByRole('checkbox', { name: /^I acknowledge/ }));
      await user.click(screen.getByRole('radio', { name: 'Enable' }));
      const period = screen.getByRole('spinbutton', { name: 'Default retention period' });

      // Act
      await user.type(period, '36501');
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      const daysError = await screen.findByText('Enter up to 36,500 days.');
      await user.click(screen.getByRole('button', { name: 'Default retention period unit Days' }));
      await user.click(await screen.findByRole('option', { name: 'Years' }));
      await user.clear(period);
      await user.type(period, '101');
      const yearsError = await screen.findByText('Enter up to 100 years.');

      // Assert
      expect(daysError).toBeDefined();
      expect(yearsError).toBeDefined();
      expect(api.requestsTo(route)).toEqual([]);
    });
  });

  describe('EditAccessLoggingPage', () => {
    const route = `PUT ${BUCKET_API}/access-logging`;

    it('should split the destination and save the key format', async () => {
      // Arrange
      const user = userEvent.setup();
      const api = mockProperties({}, { [route]: { status: HTTP_NO_CONTENT } });
      renderEditPage('logging', <EditAccessLoggingPage />);

      // Act
      await user.click(await screen.findByRole('radio', { name: 'Enable' }));
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      const errorText = await screen.findByText(/^Enter a destination such as/);
      await user.type(screen.getByRole('textbox', { name: 'Destination' }), 's3://logs/a/b');
      await user.click(screen.getByRole('radio', { name: /SourceAccountId/ }));
      await user.click(screen.getByRole('radio', { name: 'Log file delivery time' }));
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(errorText).toBeDefined();
      expect(await screen.findByTestId('location')).toBeInTheDocument();
      expect(api.requestsTo(route).map((request) => request.body)).toEqual([
        {
          logging: { targetBucket: 'logs', targetPrefix: 'a/b', keyFormat: 'delivery-time' },
          loaded: null,
        },
      ]);
    });

    it('should keep what was entered when the logging was changed elsewhere', async () => {
      // Arrange
      const user = userEvent.setup();
      const logging: AccessLogging = {
        targetBucket: 'logs',
        targetPrefix: 'a/',
        keyFormat: 'simple',
      };
      const newLogging: AccessLogging = { ...logging, keyFormat: 'event-time' };
      const api = mockS3Api({
        ...bucketRoute('demo'),
        ...changedElsewhere({
          read: PROPERTIES_ROUTE,
          save: route,
          before: createProperties({ accessLogging: { status: 'ok', value: logging } }),
          after: createProperties({ accessLogging: { status: 'ok', value: newLogging } }),
        }),
      });
      renderEditPage('logging', <EditAccessLoggingPage />);

      // Act
      const destination = await screen.findByRole('textbox', { name: 'Destination' });
      await user.type(destination, 'b/');
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      const alertText = await screen.findByText(
        'Server access logging changed since you opened this page',
      );
      const keptValue = (destination as HTMLInputElement).value;
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(alertText).toBeDefined();
      expect(keptValue).toBe('s3://logs/a/b/');
      expect(await screen.findByTestId('location')).toBeInTheDocument();
      const input = { ...logging, targetPrefix: 'a/b/' };
      expect(api.requestsTo(route).map((request) => request.body)).toEqual([
        { logging: input, loaded: logging },
        { logging: input, loaded: newLogging },
      ]);
    });
  });

  describe('EditWebsitePage', () => {
    it('should check the documents and the rules before it saves', async () => {
      // Arrange
      const user = userEvent.setup();
      const route = `PUT ${BUCKET_API}/website`;
      const api = mockProperties({}, { [route]: { status: HTTP_NO_CONTENT } });
      renderEditPage('website', <EditWebsitePage />);
      await user.click(await screen.findByRole('radio', { name: 'Enable' }));
      const rulesEditor = screen.getByLabelText('Redirection rules - optional');

      // Act
      fireEvent.change(rulesEditor, { target: { value: '{}' } });
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      const errors = [
        await screen.findByText('Enter an index document.'),
        screen.getByText('The redirection rules must be a JSON array of rules.'),
      ];
      const rules = [{ Redirect: { ReplaceKeyWith: 'home.html' } }];
      fireEvent.change(rulesEditor, { target: { value: JSON.stringify(rules) } });
      await user.type(screen.getByPlaceholderText('index.html'), 'index.html');
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(errors).toHaveLength(2);
      expect(await screen.findByTestId('location')).toBeInTheDocument();
      expect(api.requestsTo(route).map((request) => request.body)).toEqual([
        {
          hostingType: 'host',
          indexDocument: 'index.html',
          errorDocument: null,
          redirectionRules: rules,
          loaded: null,
        },
      ]);
    });

    it('should not send a request for "Disable" that nobody touched', async () => {
      // Arrange
      const user = userEvent.setup();
      const route = `DELETE ${BUCKET_API}/website`;
      const api = mockProperties({}, { [route]: { status: HTTP_NO_CONTENT } });
      renderEditPage('website', <EditWebsitePage />);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByTestId('location')).toBeInTheDocument();
      expect(api.requestsTo(route)).toHaveLength(0);
    });

    it('should keep what was entered when the website was changed elsewhere', async () => {
      // Arrange
      const user = userEvent.setup();
      const route = `PUT ${BUCKET_API}/website`;
      const website: StaticWebsite = {
        hostingType: 'host',
        indexDocument: 'index.html',
        errorDocument: null,
        redirectionRules: [],
        endpoint: 'https://127.0.0.1:9297/_aws/s3-website/demo/',
      };
      const newWebsite: StaticWebsite = { ...website, errorDocument: 'error.html' };
      const api = mockS3Api({
        ...bucketRoute('demo'),
        ...changedElsewhere({
          read: PROPERTIES_ROUTE,
          save: route,
          before: createProperties({ website: { status: 'ok', value: website } }),
          after: createProperties({ website: { status: 'ok', value: newWebsite } }),
        }),
      });
      renderEditPage('website', <EditWebsitePage />);

      // Act
      const indexDocument = await screen.findByPlaceholderText('index.html');
      await user.clear(indexDocument);
      await user.type(indexDocument, 'home.html');
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      const alertText = await screen.findByText(
        'Static website hosting changed since you opened this page',
      );
      const keptValue = (indexDocument as HTMLInputElement).value;
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(alertText).toBeDefined();
      expect(keptValue).toBe('home.html');
      expect(await screen.findByTestId('location')).toBeInTheDocument();
      const loadedWebsites = api
        .requestsTo(route)
        .map((request) => (request.body as { loaded: StaticWebsite }).loaded);
      expect(loadedWebsites).toEqual([website, newWebsite]);
    });

    it('should delete the configuration when hosting is disabled', async () => {
      // Arrange
      const user = userEvent.setup();
      const route = `DELETE ${BUCKET_API}/website`;
      const api = mockProperties(
        {
          website: {
            status: 'ok',
            value: {
              hostingType: 'redirect',
              hostName: 'example.com',
              protocol: null,
              endpoint: 'https://127.0.0.1:9297/_aws/s3-website/demo/',
            },
          },
        },
        { [route]: { status: HTTP_NO_CONTENT } },
      );
      renderEditPage('website', <EditWebsitePage />);

      // Act
      await user.click(await screen.findByRole('radio', { name: 'Disable' }));
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByTestId('location')).toBeInTheDocument();
      expect(api.requestsTo(route)).toHaveLength(1);
    });
  });

  describe('ArchiveConfigurationPage', () => {
    const route = `PUT ${BUCKET_API}/archive-configurations`;
    const configuration = {
      name: 'reports',
      enabled: true,
      filter: { prefix: 'reports/', tags: {} },
      archiveAccessDays: 90,
      deepArchiveAccessDays: null,
    };
    const overrides: Partial<BucketProperties> = {
      archiveConfigurations: { status: 'ok', value: [configuration] },
    };

    function renderConfigurationPage(path: string) {
      return renderSettingsRoute(path, [
        {
          path: s3Paths.createConfigurationPattern('archive'),
          element: <ArchiveConfigurationPage />,
        },
        {
          path: s3Paths.editConfigurationPattern('archive'),
          element: <ArchiveConfigurationPage />,
        },
        { path: s3Paths.bucketPattern, element: <LocationProbe /> },
      ]);
    }

    it('should reject a taken name, an empty filter and too few days', async () => {
      // Arrange
      const user = userEvent.setup();
      const api = mockProperties(overrides, { [route]: { status: HTTP_NO_CONTENT } });
      renderConfigurationPage(s3Paths.createConfiguration('demo', 'archive'));

      // Act
      await user.type(await screen.findByLabelText('Configuration name'), 'reports');
      await user.click(screen.getByRole('radio', { name: /^Limit the scope/ }));
      await user.click(screen.getByRole('checkbox', { name: 'Archive Access tier' }));
      await user.type(screen.getByLabelText('Days until transition to Archive Access tier'), '89');
      await user.click(screen.getByRole('button', { name: 'Create' }));

      // Assert
      expect(
        await screen.findByText('A configuration named "reports" already exists.'),
      ).toBeInTheDocument();
      expect(screen.getByText('Enter a prefix or add at least one tag.')).toBeInTheDocument();
      expect(screen.getByText('Enter a whole number from 90 to 730.')).toBeInTheDocument();
      expect(api.requestsTo(route)).toHaveLength(0);
    });

    it('should show the error of an empty tag row once, under its key', async () => {
      // Arrange
      const user = userEvent.setup();
      mockProperties(overrides, { [route]: { status: HTTP_NO_CONTENT } });
      renderConfigurationPage(s3Paths.createConfiguration('demo', 'archive'));
      await user.type(await screen.findByLabelText('Configuration name'), 'cold');
      await user.click(screen.getByRole('radio', { name: /^Limit the scope/ }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Add tag' }));
      await user.click(screen.getByRole('button', { name: 'Create' }));

      // Assert
      expect(await screen.findByText('Enter a tag key.')).toBeInTheDocument();
      expect(screen.queryByText('Every tag needs a key of its own.')).not.toBeInTheDocument();
    });

    it('should ask for more Deep Archive days than Archive days', async () => {
      // Arrange
      const user = userEvent.setup();
      const api = mockProperties(overrides, { [route]: { status: HTTP_NO_CONTENT } });
      renderConfigurationPage(s3Paths.createConfiguration('demo', 'archive'));

      // Act
      await user.type(await screen.findByLabelText('Configuration name'), 'cold');
      await user.click(screen.getByRole('checkbox', { name: 'Archive Access tier' }));
      await user.type(screen.getByLabelText('Days until transition to Archive Access tier'), '200');
      await user.click(screen.getByRole('checkbox', { name: 'Deep Archive Access tier' }));
      await user.type(
        screen.getByLabelText('Days until transition to Deep Archive Access tier'),
        '180',
      );
      await user.click(screen.getByRole('button', { name: 'Create' }));

      // Assert
      expect(
        await screen.findByText('Enter more days than for the Archive Access tier (200).'),
      ).toBeInTheDocument();
      expect(api.requestsTo(route)).toHaveLength(0);
    });

    it('should edit the configuration named in the URL', async () => {
      // Arrange
      const user = userEvent.setup();
      const api = mockProperties(overrides, { [route]: { status: HTTP_NO_CONTENT } });
      renderConfigurationPage(s3Paths.editConfiguration('demo', 'archive', 'reports'));

      // Act
      await user.click(await screen.findByRole('checkbox', { name: 'Deep Archive Access tier' }));
      await user.type(
        screen.getByLabelText('Days until transition to Deep Archive Access tier'),
        '180',
      );
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByTestId('location')).toBeInTheDocument();
      expect(api.requestsTo(route)[0]?.body).toEqual({
        ...configuration,
        deepArchiveAccessDays: 180,
        loaded: configuration,
      });
    });

    it('should store a configuration again that was deleted elsewhere', async () => {
      // Arrange
      const user = userEvent.setup();
      const api = mockS3Api({
        ...bucketRoute('demo'),
        ...changedElsewhere({
          read: PROPERTIES_ROUTE,
          save: route,
          before: createProperties(overrides),
          after: createProperties({ archiveConfigurations: { status: 'ok', value: [] } }),
        }),
      });
      renderConfigurationPage(s3Paths.editConfiguration('demo', 'archive', 'reports'));

      // Act
      await user.click(await screen.findByRole('radio', { name: 'Disable' }));
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      const alertText = await screen.findByText(/It was deleted\. Saving again stores yours\./);
      const isKept = (screen.getByRole('radio', { name: 'Disable' }) as HTMLInputElement).checked;
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(alertText).toBeDefined();
      expect(isKept).toBe(true);
      expect(await screen.findByTestId('location')).toBeInTheDocument();
      expect(api.requestsTo(route).map((request) => request.body)).toEqual([
        { ...configuration, enabled: false, loaded: configuration },
        { ...configuration, enabled: false, loaded: null },
      ]);
    });

    it('should say when the configuration in the URL does not exist', async () => {
      // Arrange
      mockProperties(overrides);

      // Act
      renderConfigurationPage(s3Paths.editConfiguration('demo', 'archive', 'gone'));

      // Assert
      expect(await screen.findByText('Archive configuration not found')).toBeInTheDocument();
    });
  });
});
