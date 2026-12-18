import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';

import { createObject, FILE_ROW, FOLDER_ROW, OBJECT_ROUTE } from '../object-test-data';
import { createPermissions, PERMISSIONS_ROUTE } from '../permissions/permissions-test-data';
import { LocationProbe, renderSettingsRoute } from '../properties/render-settings-route';
import { type ObjectActionId, s3Paths } from '../s3-paths';
import { bucketRoute, mockS3Api, type MockRoute } from '../s3-test-utils';
import type { ObjectRow } from '../s3-types';
import { CalculateSizePage } from './CalculateSizePage';
import { CopyObjectsPage, MoveObjectsPage } from './CopyObjectsPage';
import { EditMetadataPage } from './EditMetadataPage';
import { EditObjectEncryptionPage } from './EditObjectEncryptionPage';
import { EditObjectTagsPage } from './EditObjectTagsPage';
import { EditStorageClassPage } from './EditStorageClassPage';
import { MakePublicPage } from './MakePublicPage';
import { RestoreObjectsPage } from './RestoreObjectsPage';

const ALL_SUCCEEDED: MockRoute = { body: { succeededCount: 1, failed: [] } };
const FILE_TARGET = { objects: [{ key: 'docs/hello.txt' }], prefixes: [] };
const FOLDER_TARGET = { objects: [], prefixes: ['docs/img/'] };

function actionRoute(action: string, bucketName = 'demo'): string {
  return `POST /api/s3/buckets/${bucketName}/object-actions/${action}`;
}

/** Opens an action page the way the Actions menu does, with the rows in the router state. */
function setup(
  actionId: ObjectActionId,
  page: ReactElement,
  rows: ObjectRow[],
  routes: Record<string, MockRoute>,
  bucketName = 'demo',
) {
  const api = mockS3Api({ ...bucketRoute(bucketName), ...routes });
  const entry = {
    pathname: s3Paths.objectAction(bucketName, actionId, ''),
    search: '?prefix=docs%2F',
    state: { rows },
  };
  renderSettingsRoute(entry, [
    { path: s3Paths.objectActionPattern(actionId), element: page },
    { path: s3Paths.bucketPattern, element: <LocationProbe /> },
  ]);
  return { api, user: userEvent.setup() };
}

describe('CopyObjectsPage', () => {
  it('should ask for a folder as the destination', async () => {
    const { api, user } = setup('copy', <CopyObjectsPage />, [FILE_ROW], {
      [actionRoute('copy')]: ALL_SUCCEEDED,
    });

    await user.type(await screen.findByRole('textbox', { name: 'Destination' }), 's3://other/a');
    await user.click(screen.getByRole('button', { name: 'Copy' }));

    expect(await screen.findByText(/Enter a destination such as/)).toBeInTheDocument();
    expect(api.requestsTo(actionRoute('copy'))).toHaveLength(0);
  });

  it('should say that copies into a directory bucket get no tags', async () => {
    const { user } = setup('copy', <CopyObjectsPage />, [FILE_ROW], {});

    await user.type(
      await screen.findByRole('textbox', { name: 'Destination' }),
      's3://logs--use1-az4--x-s3/in/',
    );

    expect(
      screen.getByText("Directory buckets don't keep object tags: the copies get none."),
    ).toBeInTheDocument();
  });

  it('should copy objects and folders, show the results and go back to the folder', async () => {
    const failure = { key: 'docs/img/a.png', message: 'The object is archived.' };
    const { api, user } = setup('copy', <CopyObjectsPage />, [FILE_ROW, FOLDER_ROW], {
      [actionRoute('copy')]: { body: { succeededCount: 4, failed: [failure] } },
    });
    await user.type(
      await screen.findByRole('textbox', { name: 'Destination' }),
      's3://other/backup/',
    );
    await user.click(screen.getByRole('radio', { name: /Don't specify settings/ }));

    await user.click(screen.getByRole('button', { name: 'Copy' }));

    expect(await screen.findByRole('heading', { name: 'Copy: status' })).toBeInTheDocument();
    expect(screen.getByText('4 objects')).toBeInTheDocument();
    expect(screen.getByText('s3://other/backup/')).toBeInTheDocument();
    expect(screen.getByText('The object is archived.')).toBeInTheDocument();
    expect(api.requestsTo(actionRoute('copy'))[0]?.body).toEqual({
      targets: { ...FILE_TARGET, prefixes: ['docs/img/'] },
      basePrefix: 'docs/',
      destinationBucket: 'other',
      destinationPrefix: 'backup/',
      copiesSettings: false,
    });
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/s3/buckets/demo?prefix=docs%2F');
  });

  it('should move to the root of a bucket with the settings by default', async () => {
    const { api, user } = setup('move', <MoveObjectsPage />, [FILE_ROW], {
      [actionRoute('move')]: ALL_SUCCEEDED,
    });
    await user.type(await screen.findByRole('textbox', { name: 'Destination' }), 's3://other');

    await user.click(screen.getByRole('button', { name: 'Move' }));

    expect(await screen.findByText('Successfully moved objects.')).toBeInTheDocument();
    expect(api.requestsTo(actionRoute('move'))[0]?.body).toMatchObject({
      destinationBucket: 'other',
      destinationPrefix: '',
      copiesSettings: true,
    });
  });
});

describe('EditStorageClassPage', () => {
  it('should start from the class of the object and save another one', async () => {
    const row = { ...FILE_ROW, storageClass: 'STANDARD_IA' };
    const { api, user } = setup('storageclass', <EditStorageClassPage />, [row], {
      [actionRoute('storage-class')]: ALL_SUCCEEDED,
    });
    expect(await screen.findByRole('radio', { name: 'Standard-IA' })).toBeChecked();

    await user.click(screen.getByRole('radio', { name: 'Glacier Instant Retrieval' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Successfully edited storage class.')).toBeInTheDocument();
    expect(api.requestsTo(actionRoute('storage-class'))[0]?.body).toEqual({
      targets: FILE_TARGET,
      storageClass: 'GLACIER_IR',
    });
  });
});

describe('EditObjectEncryptionPage', () => {
  const ROUTE = actionRoute('encryption');

  it('should leave the encryption to the bucket by default', async () => {
    const { api, user } = setup('encryption', <EditObjectEncryptionPage />, [FOLDER_ROW], {
      [ROUTE]: ALL_SUCCEEDED,
    });

    await user.click(await screen.findByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(api.requestsTo(ROUTE)[0]?.body).toEqual({ targets: FOLDER_TARGET, encryption: null }),
    );
  });

  it('should send the chosen encryption key', async () => {
    const { api, user } = setup('encryption', <EditObjectEncryptionPage />, [FILE_ROW], {
      [ROUTE]: ALL_SUCCEEDED,
    });

    await user.click(await screen.findByRole('radio', { name: /Specify an encryption key/ }));
    await user.click(screen.getByRole('radio', { name: /DSSE-KMS/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(api.requestsTo(ROUTE)[0]?.body).toEqual({
        targets: FILE_TARGET,
        encryption: {
          type: 'aws:kms:dsse',
          kmsKeyId: 'alias/aws/s3',
          bucketKeyEnabled: false,
        },
      }),
    );
  });

  it('should offer the AWS managed key and the Bucket Key for SSE-KMS', async () => {
    setup('encryption', <EditObjectEncryptionPage />, [FILE_ROW], { [ROUTE]: ALL_SUCCEEDED });
    const user = userEvent.setup();

    await user.click(await screen.findByRole('radio', { name: /Specify an encryption key/ }));
    await user.click(screen.getByRole('radio', { name: /\(SSE-KMS\)/ }));

    expect(screen.getByRole('combobox', { name: 'AWS KMS key' })).toHaveValue('alias/aws/s3');
    expect(screen.getByRole('radiogroup', { name: 'Bucket Key' })).toBeInTheDocument();
  });

  describe('when the bucket is a directory bucket', () => {
    const bucketName = 'logs--use1-az4--x-s3';
    const route = actionRoute('encryption', bucketName);

    function setupDirectoryBucket() {
      return setup(
        'encryption',
        <EditObjectEncryptionPage />,
        [FILE_ROW],
        { [route]: ALL_SUCCEEDED },
        bucketName,
      );
    }

    it('should offer only SSE-S3 and SSE-KMS, without the AWS managed key or a Bucket Key', async () => {
      const { user } = setupDirectoryBucket();
      await user.click(await screen.findByRole('radio', { name: /Specify an encryption key/ }));

      await user.click(screen.getByRole('radio', { name: /\(SSE-KMS\)/ }));

      const encryptionTypes = screen.getByRole('radiogroup', { name: 'Encryption type' });
      expect(within(encryptionTypes).getAllByRole('radio')).toHaveLength(2);
      expect(within(encryptionTypes).getByRole('radio', { name: /\(SSE-S3\)/ })).toBeVisible();
      expect(screen.getByRole('combobox', { name: 'AWS KMS key' })).toHaveValue('');
      expect(screen.queryByRole('radiogroup', { name: 'Bucket Key' })).not.toBeInTheDocument();
    });

    it('should send the chosen key and leave the Bucket Key to S3', async () => {
      const { api, user } = setupDirectoryBucket();
      await user.click(await screen.findByRole('radio', { name: /Specify an encryption key/ }));
      await user.click(screen.getByRole('radio', { name: /\(SSE-KMS\)/ }));

      await user.type(screen.getByRole('combobox', { name: 'AWS KMS key' }), 'alias/logs');
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      await waitFor(() =>
        expect(api.requestsTo(route)[0]?.body).toEqual({
          targets: FILE_TARGET,
          encryption: { type: 'aws:kms', kmsKeyId: 'alias/logs', bucketKeyEnabled: true },
        }),
      );
    });
  });
});

describe('EditMetadataPage', () => {
  const ROUTE = actionRoute('metadata');

  it('should replace the metadata of a single object, starting from its own', async () => {
    const { api, user } = setup('metadata', <EditMetadataPage />, [FILE_ROW], {
      [OBJECT_ROUTE]: { body: { object: createObject() } },
      [ROUTE]: ALL_SUCCEEDED,
    });
    const ownerValue = await screen.findByRole('textbox', { name: 'Value of metadata 2' });
    await user.clear(ownerValue);
    await user.type(ownerValue, 'Ωμέγα');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getByText('Use US-ASCII characters only.')).toBeInTheDocument();

    await user.clear(ownerValue);
    await user.type(ownerValue, 'you');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(api.requestsTo(ROUTE)[0]?.body).toEqual({
        targets: FILE_TARGET,
        mode: 'replace',
        metadata: { system: { 'Content-Type': 'text/plain' }, user: { owner: 'you' } },
      }),
    );
  });

  it('should add metadata to the objects of a folder', async () => {
    const { api, user } = setup('metadata', <EditMetadataPage />, [FOLDER_ROW], {
      [ROUTE]: ALL_SUCCEEDED,
    });

    await user.click(await screen.findByRole('button', { name: 'Add metadata' }));
    await user.click(screen.getByRole('button', { name: /Type of metadata 1/ }));
    await user.click(screen.getByRole('option', { name: 'User defined' }));
    await user.type(screen.getByRole('textbox', { name: 'Key of metadata 1' }), 'x-amz-meta-Team');
    await user.type(screen.getByRole('textbox', { name: 'Value of metadata 1' }), 'web');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(api.requestsTo(ROUTE)[0]?.body).toEqual({
        targets: FOLDER_TARGET,
        mode: 'add',
        metadata: { system: {}, user: { team: 'web' } },
      }),
    );
  });
});

describe('EditObjectTagsPage', () => {
  it('should start from the tags of the chosen version and replace them', async () => {
    const row = { ...FILE_ROW, version: { id: 'v1', isLatest: false, isDeleteMarker: false } };
    const { api, user } = setup('tags', <EditObjectTagsPage />, [row], {
      [`${OBJECT_ROUTE}&versionId=v1`]: { body: { object: createObject() } },
      [actionRoute('tags')]: ALL_SUCCEEDED,
    });
    const value = await screen.findByDisplayValue('docs');
    await user.clear(value);
    await user.type(value, 'web');

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(api.requestsTo(actionRoute('tags'))[0]?.body).toEqual({
        targets: { objects: [{ key: 'docs/hello.txt', versionId: 'v1' }], prefixes: [] },
        mode: 'replace',
        tags: { team: 'web' },
      }),
    );
  });
});

describe('RestoreObjectsPage', () => {
  it('should check the days and send the retrieval tier', async () => {
    const { api, user } = setup('restore', <RestoreObjectsPage />, [FILE_ROW], {
      [actionRoute('restore')]: ALL_SUCCEEDED,
    });
    const days = await screen.findByRole('spinbutton', { name: /Number of days/ });
    await user.clear(days);
    await user.click(screen.getByRole('button', { name: 'Initiate restore' }));
    expect(screen.getByText('Enter a whole number above 0.')).toBeInTheDocument();

    await user.type(days, '7');
    await user.click(screen.getByRole('radio', { name: /Bulk retrieval/ }));
    await user.click(screen.getByRole('button', { name: 'Initiate restore' }));

    await waitFor(() =>
      expect(api.requestsTo(actionRoute('restore'))[0]?.body).toEqual({
        targets: FILE_TARGET,
        days: 7,
        tier: 'Bulk',
      }),
    );
  });
});

describe('MakePublicPage', () => {
  it('should stay disabled while ACLs are disabled for the bucket', async () => {
    setup('public', <MakePublicPage />, [FILE_ROW], {
      [PERMISSIONS_ROUTE]: {
        body: createPermissions({ ownership: { status: 'ok', value: 'BucketOwnerEnforced' } }),
      },
    });

    expect(await screen.findByText('ACLs are disabled for this bucket')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Make public' })).toBeDisabled();
  });
});

describe('CalculateSizePage', () => {
  it('should add up the objects of the selection', async () => {
    const { api } = setup('size', <CalculateSizePage />, [FILE_ROW, FOLDER_ROW], {
      [actionRoute('total-size')]: { body: { objectCount: 12, totalSize: 2048 } },
    });

    expect(await screen.findByText('2.0 KB')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    const objects = screen.getByRole('table', { name: 'Specified objects' });
    expect(within(objects).getByText('img/')).toBeInTheDocument();
    expect(api.requestsTo(actionRoute('total-size'))[0]?.body).toEqual({
      targets: { ...FILE_TARGET, prefixes: ['docs/img/'] },
    });
  });
});
