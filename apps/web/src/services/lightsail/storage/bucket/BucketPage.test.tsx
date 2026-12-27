import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import {
  errorBody,
  getRequestBodies,
  lateRoute,
  mockApi,
  renderApp,
} from '../../../../test/test-utils';
import { catalogRoutes, testInstance } from '../../lightsail-test-data';
import {
  BUCKET_BUNDLES_API,
  BUCKETS_API,
  INSTANCES_API,
  bucketApi,
  objectsApi,
  testAccessKey,
  testBucket,
  testBucketBundles,
  testListing,
} from '../storage-test-data';
import type { BucketSummary } from '../storage-types';

const NAME = 'lc-ls-st-bucket';
const PAGE = `/lightsail/storage/buckets/${NAME}`;
const ACCESS_KEYS_API = bucketApi(NAME, '/access-keys');

function mockBucketPage(
  bucket: BucketSummary = testBucket(),
  extra: Parameters<typeof mockApi>[0] = {},
) {
  return mockApi({
    ...catalogRoutes,
    [BUCKET_BUNDLES_API]: { body: { bundles: testBucketBundles } },
    [BUCKETS_API]: { body: { buckets: [bucket] } },
    [bucketApi(NAME)]: { body: { bucket } },
    [objectsApi(NAME)]: { body: testListing() },
    [ACCESS_KEYS_API]: { body: { accessKeys: [] } },
    [INSTANCES_API]: { body: { instances: [] } },
    ...extra,
  });
}

async function openTab(label: string) {
  const user = userEvent.setup();
  renderApp(PAGE);
  await screen.findByRole('heading', { level: 1, name: NAME });
  await user.click(await screen.findByRole('tab', { name: label }));
  return user;
}

describe('BucketPage', () => {
  describe('header', () => {
    it('should show the plan, the copyable URL and Change plan', async () => {
      // Arrange
      mockBucketPage();

      // Act
      renderApp(PAGE);

      // Assert
      expect(await screen.findByRole('heading', { level: 1, name: NAME })).toBeInTheDocument();
      expect(
        await screen.findByText('5 GB storage, 25 GB transfer ($1 USD per month)'),
      ).toBeInTheDocument();
      expect(screen.getByText(`https://127.0.0.1:9297/${NAME}`)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Copy Bucket URL' })).toBeInTheDocument();
      expect(screen.getByText('All objects are private')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Change plan' })).toBeInTheDocument();
    });

    it('should hide Change plan once the plan was changed', async () => {
      // Arrange
      mockBucketPage(testBucket({ ableToUpdateBundle: false, bundleId: 'medium_1_0' }));

      // Act
      renderApp(PAGE);

      // Assert
      expect(
        await screen.findByText('100 GB storage, 250 GB transfer ($3 USD per month)'),
      ).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Change plan' })).toBeNull();
    });

    it('should change the plan in the dialog', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockBucketPage(testBucket(), {
        [`PUT ${bucketApi(NAME, '/bundle')}`]: { status: 204 },
      });
      renderApp(PAGE);
      await user.click(await screen.findByRole('button', { name: 'Change plan' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Change plan' }));

      // Act
      await user.click(dialog.getByRole('radio', { name: /^250 GB/ }));
      await user.click(dialog.getByRole('button', { name: 'Change plan' }));

      // Assert
      expect(await screen.findByText(`Changed the plan of ${NAME}.`)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', bucketApi(NAME, '/bundle'))).toEqual([
        { bundleId: 'large_1_0' },
      ]);
    });

    it('should show the not-found state for a missing bucket', async () => {
      // Arrange
      mockApi({
        ...catalogRoutes,
        [bucketApi(NAME)]: { status: 404, body: errorBody('NotFoundException', 'missing') },
        [objectsApi(NAME)]: { status: 404, body: errorBody('NoSuchBucket', 'missing') },
      });

      // Act
      renderApp(PAGE);

      // Assert
      expect(await screen.findByText('Bucket not found')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Go to Storage' })).toBeInTheDocument();
    });
  });

  describe('Objects tab', () => {
    it('should list folders and objects and open a folder', async () => {
      // Arrange
      const user = userEvent.setup();
      mockBucketPage(testBucket(), {
        [objectsApi(NAME, 'docs/')]: {
          body: testListing({
            prefix: 'docs/',
            folders: [],
            objects: [
              {
                key: 'docs/hello.txt',
                name: 'hello.txt',
                size: 11,
                lastModified: '2026-11-21T14:02:01.000Z',
              },
            ],
          }),
        },
      });
      renderApp(PAGE);
      const table = await screen.findByRole('table', { name: 'Objects' });
      expect(await within(table).findByText('root.txt')).toBeInTheDocument();
      expect(within(table).getByText('2 KB')).toBeInTheDocument();

      // Act
      await user.click(within(table).getByText('docs/'));

      // Assert
      expect(await within(table).findByText('hello.txt')).toBeInTheDocument();
      expect(within(table).getByText('11 B')).toBeInTheDocument();
      expect(within(table).queryByText('root.txt')).toBeNull();
    });

    it('should link Download to the object of a single selection', async () => {
      // Arrange
      const user = userEvent.setup();
      mockBucketPage();
      renderApp(PAGE);
      await screen.findByText('root.txt');

      // Act
      await user.click(screen.getByRole('checkbox', { name: 'Select root.txt' }));

      // Assert
      const download = screen.getByRole('link', { name: 'Download' });
      expect(download).toHaveAttribute(
        'href',
        `/api/lightsail/buckets/${NAME}/objects/download?key=root.txt`,
      );
      expect(download).toHaveAttribute('download', 'root.txt');
    });

    it('should upload the chosen files into the bucket', async () => {
      // Arrange
      const user = userEvent.setup();
      const uploadApi = `PUT ${bucketApi(NAME, '/objects')}?key=hello.txt`;
      const fetchMock = mockBucketPage(testBucket(), { [uploadApi]: { status: 201, body: {} } });
      renderApp(PAGE);
      await screen.findByText('root.txt');
      await user.click(screen.getByRole('button', { name: 'Upload' }));
      const dialog = await screen.findByRole('dialog', { name: 'Upload files' });
      const input = dialog.querySelector<HTMLInputElement>('input[type="file"]');
      if (!input) throw new Error('No file input');

      // Act
      await user.upload(input, new File(['hello world'], 'hello.txt', { type: 'text/plain' }));
      await user.click(within(dialog).getByRole('button', { name: 'Upload' }));

      // Assert
      expect(await screen.findByText(`Uploaded 1 file to ${NAME}.`)).toBeInTheDocument();
      const uploads = fetchMock.mock.calls.filter(
        ([path, init]) =>
          String(path) === `${bucketApi(NAME, '/objects')}?key=hello.txt` &&
          (init as RequestInit).method === 'PUT',
      );
      expect(uploads).toHaveLength(1);
      expect((uploads[0]?.[1] as RequestInit).headers).toMatchObject({
        'Content-Type': 'text/plain',
      });
    });

    it('should create a folder in the folder being browsed', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockBucketPage(testBucket(), {
        [`POST ${bucketApi(NAME, '/folders')}`]: { status: 201, body: { key: 'drafts/' } },
      });
      renderApp(PAGE);
      await screen.findByText('root.txt');
      await user.click(screen.getByRole('button', { name: 'Create folder' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Create folder' }));

      // Act
      await user.type(dialog.getByRole('textbox', { name: 'Folder name' }), 'drafts');
      await user.click(dialog.getByRole('button', { name: 'Create folder' }));

      // Assert
      expect(await screen.findByText('Created the folder drafts/.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', bucketApi(NAME, '/folders'))).toEqual([
        { prefix: '', folderName: 'drafts' },
      ]);
    });

    it('should delete the selected object and folder', async () => {
      // Arrange
      const user = userEvent.setup();
      let isDeleted = false;
      const fetchMock = mockBucketPage(testBucket(), {
        [bucketApi(NAME)]: lateRoute({ body: { bucket: testBucket() } }),
        [objectsApi(NAME)]: () => ({
          body: isDeleted ? { ...testListing(), folders: [], objects: [] } : testListing(),
        }),
        [`DELETE ${bucketApi(NAME, '/objects')}`]: () => {
          isDeleted = true;
          return { body: { deletedCount: 3 } };
        },
      });
      renderApp(PAGE);
      await screen.findByText('root.txt');
      await user.click(screen.getByRole('checkbox', { name: 'Select root.txt' }));
      await user.click(screen.getByRole('checkbox', { name: 'Select docs/' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Delete 2 items?' }));
      await user.click(dialog.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText(`Deleted 3 objects from ${NAME}.`)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'DELETE', bucketApi(NAME, '/objects'))).toEqual([
        { keys: ['root.txt'], prefixes: ['docs/'] },
      ]);
    });
  });

  describe('Permissions tab', () => {
    it('should make every object public', async () => {
      // Arrange
      const fetchMock = mockBucketPage(testBucket(), {
        [`PATCH ${bucketApi(NAME)}`]: { status: 204 },
      });
      const user = await openTab('Permissions');

      // Act
      await user.click(await screen.findByRole('radio', { name: /All objects are public/ }));
      await user.click(screen.getByRole('button', { name: 'Save' }));

      // Assert
      expect(
        await screen.findByText(`Saved the access permissions of ${NAME}.`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', bucketApi(NAME))).toEqual([
        {
          accessRules: { getObject: 'public' },
          loaded: { accessRules: testBucket().accessRules },
        },
      ]);
    });

    it('should make the bucket private again only after it said that somebody made it public', async () => {
      // Arrange
      const privateRules = { getObject: 'private' as const, allowPublicOverrides: false };
      const publicRules = { getObject: 'public' as const, allowPublicOverrides: false };
      const fetchMock = mockBucketPage(
        testBucket(),
        changedElsewhere({
          read: bucketApi(NAME),
          save: `PATCH ${bucketApi(NAME)}`,
          before: { bucket: testBucket({ accessRules: privateRules }) },
          after: { bucket: testBucket({ accessRules: publicRules }) },
        }),
      );
      const user = await openTab('Permissions');
      await user.click(await screen.findByRole('checkbox', { name: /Allow individual objects/ }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Save' }));
      await screen.findByText(
        /replaces what is stored now: all objects are public \(read-only\)\./,
      );
      await user.click(screen.getByRole('button', { name: 'Save' }));

      // Assert
      await screen.findByText(`Saved the access permissions of ${NAME}.`);
      expect(getRequestBodies(fetchMock, 'PATCH', bucketApi(NAME))).toEqual([
        { accessRules: { allowPublicOverrides: true }, loaded: { accessRules: privateRules } },
        {
          accessRules: { getObject: 'private', allowPublicOverrides: true },
          loaded: { accessRules: publicRules },
        },
      ]);
    });

    it('should show a new access key secret once and forget it on close', async () => {
      // Arrange
      const fetchMock = mockBucketPage(testBucket(), {
        [`POST ${ACCESS_KEYS_API}`]: {
          status: 201,
          body: {
            accessKey: { ...testAccessKey(), secretAccessKey: 'wHL8qYlEixh/9OgvaRADU8lOikHeur' },
          },
        },
      });
      const user = await openTab('Permissions');

      // Act
      await user.click(await screen.findByRole('button', { name: 'Create access key' }));

      // Assert
      const dialog = within(await screen.findByRole('dialog', { name: 'Access key created' }));
      expect(dialog.getByText('wHL8qYlEixh/9OgvaRADU8lOikHeur')).toBeInTheDocument();
      expect(dialog.getByText('EMULATORAKR6X2OPIGQ4')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', ACCESS_KEYS_API)).toHaveLength(1);

      // Act
      await user.click(dialog.getByRole('button', { name: 'Close' }));

      // Assert
      await waitFor(() => expect(screen.queryByText('wHL8qYlEixh/9OgvaRADU8lOikHeur')).toBeNull());
    });

    it('should not create a third access key', async () => {
      // Arrange
      mockBucketPage(testBucket(), {
        [ACCESS_KEYS_API]: {
          body: {
            accessKeys: [testAccessKey(), testAccessKey({ accessKeyId: 'EMULATORAKJGPB6RFSPO' })],
          },
        },
      });

      // Act
      await openTab('Permissions');

      // Assert
      expect(await screen.findByText('EMULATORAKJGPB6RFSPO')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Create access key' })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
    });

    it('should delete the selected access key', async () => {
      // Arrange
      const keyApi = `${ACCESS_KEYS_API}/EMULATORAKR6X2OPIGQ4`;
      let isDeleted = false;
      const fetchMock = mockBucketPage(testBucket(), {
        [ACCESS_KEYS_API]: () => ({ body: { accessKeys: isDeleted ? [] : [testAccessKey()] } }),
        [`DELETE ${keyApi}`]: () => {
          isDeleted = true;
          return { status: 204 };
        },
      });
      const user = await openTab('Permissions');
      await user.click(await screen.findByRole('radio', { name: 'Select EMULATORAKR6X2OPIGQ4' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = within(
        await screen.findByRole('dialog', { name: 'Delete EMULATORAKR6X2OPIGQ4?' }),
      );
      await user.click(dialog.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(
        await screen.findByText('Deleted the access key EMULATORAKR6X2OPIGQ4.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'DELETE', keyApi)).toHaveLength(1);
    });

    it('should give a running instance access to the bucket', async () => {
      // Arrange
      const fetchMock = mockBucketPage(testBucket(), {
        [INSTANCES_API]: {
          body: {
            instances: [testInstance(), testInstance({ name: 'lc-ls-pending', state: 'pending' })],
          },
        },
        [`PUT ${bucketApi(NAME, '/resource-access')}`]: { status: 204 },
      });
      const user = await openTab('Permissions');

      // Act
      await user.click(await screen.findByRole('button', { name: /Instance to give access/ }));
      expect(screen.queryByRole('option', { name: /lc-ls-pending/ })).toBeNull();
      await user.click(await screen.findByRole('option', { name: /lc-ls-web-1/ }));
      await user.click(screen.getByRole('button', { name: 'Give access' }));

      // Assert
      expect(await screen.findByText(`Gave lc-ls-web-1 access to ${NAME}.`)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', bucketApi(NAME, '/resource-access'))).toEqual([
        { resourceName: 'lc-ls-web-1', access: 'allow' },
      ]);
    });

    it('should add an account to the cross-account access', async () => {
      // Arrange
      const fetchMock = mockBucketPage(testBucket(), {
        [`PATCH ${bucketApi(NAME)}`]: { status: 204 },
      });
      const user = await openTab('Permissions');

      // Act
      await user.type(await screen.findByRole('textbox', { name: 'AWS account ID' }), '1234');
      await user.click(screen.getByRole('button', { name: 'Add account' }));

      // Assert
      expect(await screen.findByText('An AWS account ID is 12 digits.')).toBeInTheDocument();

      // Act
      await user.type(screen.getByRole('textbox', { name: 'AWS account ID' }), '56789012');
      await user.click(screen.getByRole('button', { name: 'Add account' }));

      // Assert
      expect(
        await screen.findByText('Gave the account 123456789012 read-only access.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', bucketApi(NAME))).toEqual([
        { readonlyAccessAccounts: ['123456789012'], loaded: { readonlyAccessAccounts: [] } },
      ]);
    });
  });

  describe('CORS', () => {
    const ownRules = [{ allowedMethods: ['GET'], allowedOrigins: ['https://www.example.com'] }];
    const editor = () =>
      screen.findByRole('textbox', { name: 'Cross-origin resource sharing (CORS)' });

    it('should save the rules, and replace those of somebody else only after it showed them', async () => {
      // Arrange
      const otherRules = [{ allowedMethods: ['PUT'], allowedOrigins: ['*'], maxAgeSeconds: 60 }];
      const fetchMock = mockBucketPage(
        testBucket(),
        changedElsewhere({
          read: bucketApi(NAME),
          save: `PATCH ${bucketApi(NAME)}`,
          before: { bucket: testBucket() },
          after: { bucket: testBucket({ corsRules: otherRules }) },
        }),
      );
      const user = await openTab('Permissions');
      fireEvent.change(await editor(), {
        target: { value: JSON.stringify({ rules: ownRules }) },
      });

      // Act
      await user.click(screen.getByRole('button', { name: 'Save CORS rules' }));
      expect(await screen.findByLabelText('Stored CORS rules')).toHaveTextContent('PUT');
      await user.click(screen.getByRole('button', { name: 'Save CORS rules' }));

      // Assert
      expect(await screen.findByText(`Saved the CORS rules of ${NAME}.`)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', bucketApi(NAME))).toEqual([
        { corsRules: ownRules, loaded: { corsRules: [] } },
        { corsRules: ownRules, loaded: { corsRules: otherRules } },
      ]);
    });

    it('should not save rules that Lightsail would refuse, and remove all with an empty editor', async () => {
      // Arrange
      const fetchMock = mockBucketPage(testBucket({ corsRules: ownRules }), {
        [`PATCH ${bucketApi(NAME)}`]: { status: 204 },
      });
      const user = await openTab('Permissions');

      // Act and assert
      fireEvent.change(await editor(), { target: { value: '{"rules": [{}]}' } });
      expect(screen.getByText(/^Rule 1 needs "allowedMethods"/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Save CORS rules' })).toBeDisabled();
      fireEvent.change(await editor(), { target: { value: '' } });
      await user.click(screen.getByRole('button', { name: 'Save CORS rules' }));
      await screen.findByText(`Saved the CORS rules of ${NAME}.`);
      expect(getRequestBodies(fetchMock, 'PATCH', bucketApi(NAME))).toEqual([
        { corsRules: [], loaded: { corsRules: ownRules } },
      ]);
    });
  });

  describe('Access logging tab', () => {
    const OFF = { enabled: false, destination: null, prefix: null };

    it('should ask for a bucket and a folder, then turn access logging on', async () => {
      // Arrange
      const fetchMock = mockBucketPage(testBucket(), {
        [BUCKETS_API]: { body: { buckets: [testBucket(), testBucket({ name: 'lc-ls-st-logs' })] } },
        [`PATCH ${bucketApi(NAME)}`]: { status: 204 },
      });
      const user = await openTab('Access logging');
      await user.click(await screen.findByRole('checkbox', { name: 'Access logging is off' }));
      await user.type(screen.getByRole('textbox', { name: /^Log file prefix/ }), 'logs');

      // Act
      await user.click(screen.getByRole('button', { name: 'Save' }));
      expect(screen.getByText('Choose a bucket.')).toBeInTheDocument();
      expect(screen.getByText(/^End the prefix with/)).toBeInTheDocument();
      await user.type(screen.getByRole('textbox', { name: /^Log file prefix/ }), '/');
      await user.click(screen.getByRole('button', { name: /^Destination bucket/ }));
      await user.click(await screen.findByRole('option', { name: 'lc-ls-st-logs' }));
      await user.click(screen.getByRole('button', { name: 'Save' }));

      // Assert
      expect(await screen.findByText(`Saved the access logging of ${NAME}.`)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', bucketApi(NAME))).toEqual([
        {
          accessLogConfig: { enabled: true, destination: 'lc-ls-st-logs', prefix: 'logs/' },
          loaded: { accessLogConfig: OFF },
        },
      ]);
    });

    it('should turn it off only after it said that the logs go to another bucket by now', async () => {
      // Arrange
      const before = { enabled: true, destination: 'lc-ls-st-logs', prefix: 'old' };
      const after = { enabled: true, destination: 'lc-ls-st-audit', prefix: null };
      const fetchMock = mockBucketPage(
        testBucket(),
        changedElsewhere({
          read: bucketApi(NAME),
          save: `PATCH ${bucketApi(NAME)}`,
          before: { bucket: testBucket({ accessLogConfig: before }) },
          after: { bucket: testBucket({ accessLogConfig: after }) },
        }),
      );
      const user = await openTab('Access logging');
      await user.click(await screen.findByRole('checkbox', { name: 'Access logging is on' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Save' }));
      await screen.findByText(/replaces what is stored now: logs go to lc-ls-st-audit\./);
      await user.click(screen.getByRole('button', { name: 'Save' }));

      // Assert
      await screen.findByText(`Saved the access logging of ${NAME}.`);
      expect(getRequestBodies(fetchMock, 'PATCH', bucketApi(NAME))).toEqual([
        { accessLogConfig: { enabled: false }, loaded: { accessLogConfig: before } },
        { accessLogConfig: { enabled: false }, loaded: { accessLogConfig: after } },
      ]);
    });
  });

  describe('Versioning tab', () => {
    it('should turn object versioning on', async () => {
      // Arrange
      const fetchMock = mockBucketPage(testBucket(), {
        [`PATCH ${bucketApi(NAME)}`]: { status: 204 },
      });
      const user = await openTab('Versioning');

      // Act
      await user.click(await screen.findByRole('checkbox', { name: 'Object versioning is off' }));

      // Assert
      expect(
        await screen.findByText(`Turned on object versioning for ${NAME}.`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', bucketApi(NAME))).toEqual([
        { versioning: 'Enabled' },
      ]);
    });

    it('should suspend versioning that is on', async () => {
      // Arrange
      const fetchMock = mockBucketPage(testBucket({ objectVersioning: 'Enabled' }), {
        [`PATCH ${bucketApi(NAME)}`]: { status: 204 },
      });
      const user = await openTab('Versioning');

      // Act
      await user.click(await screen.findByRole('checkbox', { name: 'Object versioning is on' }));

      // Assert
      expect(
        await screen.findByText(`Suspended object versioning for ${NAME}.`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', bucketApi(NAME))).toEqual([
        { versioning: 'Suspended' },
      ]);
    });
  });

  describe('Metrics tab', () => {
    it('should graph the bucket size and the object count', async () => {
      // Arrange
      mockBucketPage(testBucket(), {
        [bucketApi(NAME, '/metrics?range=1d')]: {
          body: {
            metrics: [
              { id: 'bucketSize', label: 'Bucket size', points: [] },
              { id: 'numberOfObjects', label: 'Number of objects', points: [] },
            ],
            startTime: '2026-11-20T14:00:00.000Z',
            endTime: '2026-11-21T14:00:00.000Z',
          },
        },
      });

      // Act
      await openTab('Metrics');

      // Assert
      expect(await screen.findByRole('region', { name: 'Bucket size' })).toBeInTheDocument();
      expect(screen.getByRole('region', { name: 'Number of objects' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '1d' })).toHaveAttribute('aria-pressed', 'true');
    });
  });

  describe('Delete tab', () => {
    it('should force the delete of a bucket that holds objects and go back to Storage', async () => {
      // Arrange
      const deleteApi = `${bucketApi(NAME)}?forceDelete=true`;
      const fetchMock = mockBucketPage(testBucket(), {
        [`DELETE ${deleteApi}`]: { status: 204 },
        '/api/lightsail/disks': { body: { disks: [] } },
      });
      const user = await openTab('Delete');
      await user.click(await screen.findByRole('button', { name: 'Delete bucket' }));
      const dialog = within(await screen.findByRole('dialog', { name: `Delete bucket ${NAME}?` }));

      // Act
      await user.click(dialog.getByRole('checkbox', { name: /Force delete/ }));
      await user.click(dialog.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText(`Deleted the bucket ${NAME}.`)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'DELETE', deleteApi)).toHaveLength(1);
    });

    it('should delete an empty bucket without the force option', async () => {
      // Arrange
      const fetchMock = mockBucketPage(testBucket(), {
        [objectsApi(NAME)]: { body: testListing({ folders: [], objects: [] }) },
        [`DELETE ${bucketApi(NAME)}`]: { status: 204 },
        '/api/lightsail/disks': { body: { disks: [] } },
      });
      const user = await openTab('Delete');
      await user.click(await screen.findByRole('button', { name: 'Delete bucket' }));
      const dialog = within(await screen.findByRole('dialog', { name: `Delete bucket ${NAME}?` }));

      // Act
      expect(dialog.queryByRole('checkbox', { name: /Force delete/ })).toBeNull();
      await user.click(dialog.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText(`Deleted the bucket ${NAME}.`)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'DELETE', bucketApi(NAME))).toHaveLength(1);
    });
  });
});
