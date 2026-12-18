import Flashbar from '@cloudscape-design/components/flashbar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { NotificationsProvider, useNotificationItems } from '../../../shell/notifications';
import { errorBody } from '../../../test/test-utils';
import { s3Paths } from '../s3-paths';
import { createPermissions, PERMISSIONS_ROUTE } from '../permissions/permissions-test-data';
import { bucketRoute, mockS3Api, type MockRoute } from '../s3-test-utils';
import type { UploadSettings } from './upload-settings';
import { UploadPage } from './UploadPage';

const UPLOAD_PATH = '/s3/buckets/demo/upload?prefix=docs%2F';
const HTTP_CREATED = 201;
const HTTP_FORBIDDEN = 403;

const notesFile = new File(['hello'], 'notes.txt', { type: 'text/plain' });
const reportFile = new File(['second file'], 'report.csv', { type: 'text/csv' });

/** What an upload sends when the Permissions and Properties sections are left alone. */
const DEFAULT_SETTINGS: UploadSettings = {
  storageClass: 'STANDARD',
  encryption: null,
  checksum: { algorithm: 'CRC64NVME', value: null },
  tags: {},
  metadata: { system: {}, user: {} },
  grants: null,
};

function putRoute(
  key: string,
  settings: Partial<UploadSettings> = {},
  bucketName = 'demo',
): string {
  const search = JSON.stringify({ ...DEFAULT_SETTINGS, ...settings });
  return (
    `PUT /api/s3/buckets/${bucketName}/object?key=${encodeURIComponent(key)}` +
    `&settings=${encodeURIComponent(search)}`
  );
}

const baseRoutes: Record<string, MockRoute> = {
  ...bucketRoute('demo'),
  [PERMISSIONS_ROUTE]: { body: createPermissions() },
  'GET /api/s3/buckets/demo/properties': {
    body: {
      versioning: { status: 'ok', value: { status: 'Disabled', mfaDelete: 'Disabled' } },
      tags: { status: 'ok', value: {} },
      encryption: { status: 'ok', value: null },
      objectLock: { status: 'ok', value: { enabled: false } },
    },
  },
};

function Notifications() {
  return <Flashbar items={useNotificationItems()} />;
}

/**
 * Mounts the page on its own route with the providers it needs, so these tests do not depend
 * on the rest of the S3 routes.
 */
function renderUploadPage(path = UPLOAD_PATH): void {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={queryClient}>
        <NotificationsProvider>
          <Notifications />
          <Routes>
            <Route path={s3Paths.uploadPattern} element={<UploadPage />} />
            <Route path="*" element={null} />
          </Routes>
        </NotificationsProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

async function addFiles(user: ReturnType<typeof userEvent.setup>, files: File[]): Promise<void> {
  await user.upload(await screen.findByTestId('upload-file-input'), files);
}

async function chooseUserMetadata(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.click(screen.getByRole('button', { name: /Type of metadata 1/ }));
  await user.click(await screen.findByRole('option', { name: 'User defined' }));
  await user.type(screen.getByRole('textbox', { name: 'Key of metadata 1' }), 'origin');
  await user.type(screen.getByRole('textbox', { name: 'Value of metadata 1' }), 'form');
}

function findRow(name: string): HTMLElement {
  const row = screen.getByText(name).closest('tr');
  if (!row) {
    throw new Error(`No table row for ${name}`);
  }
  return row;
}

describe('UploadPage', () => {
  describe('when the bucket has no versioning', () => {
    it('should enable Bucket Versioning only after a confirmation', async () => {
      // Arrange
      const user = userEvent.setup();
      const versioningRoute = 'PUT /api/s3/buckets/demo/versioning';
      const api = mockS3Api({ ...baseRoutes, [versioningRoute]: { status: 204 } });
      renderUploadPage();
      await user.click(await screen.findByRole('button', { name: 'Destination details' }));

      // Act
      await user.click(await screen.findByRole('button', { name: 'Enable Bucket Versioning' }));
      const dialog = await screen.findByRole('dialog');
      const requestsBeforeConfirming = api.requestsTo(versioningRoute).length;
      await user.click(within(dialog).getByRole('button', { name: 'Enable' }));

      // Assert
      expect(requestsBeforeConfirming).toBe(0);
      expect(api.requestsTo(versioningRoute).map((request) => request.body)).toEqual([
        { enabled: true },
      ]);
    });
  });

  describe('when files are added', () => {
    it('should list the files with their type and the total size in the title', async () => {
      // Arrange
      const user = userEvent.setup();
      mockS3Api(baseRoutes);
      renderUploadPage();

      // Act
      await addFiles(user, [notesFile, reportFile]);

      // Assert
      expect(await screen.findByText('notes.txt')).toBeInTheDocument();
      expect(screen.getByText('report.csv')).toBeInTheDocument();
      expect(screen.getByText('text/plain')).toBeInTheDocument();
      expect(screen.getByText('(2 total, 16.0 B)')).toBeInTheDocument();
    });

    it('should keep Upload disabled until a file is added', async () => {
      // Arrange
      const user = userEvent.setup();
      mockS3Api(baseRoutes);
      renderUploadPage();
      const uploadButton = await screen.findByRole('button', { name: 'Upload' });
      expect(uploadButton).toBeDisabled();

      // Act
      await addFiles(user, [notesFile]);

      // Assert
      expect(screen.getByRole('button', { name: 'Upload' })).toBeEnabled();
    });

    it('should remove the selected file from the table', async () => {
      // Arrange
      const user = userEvent.setup();
      mockS3Api(baseRoutes);
      renderUploadPage();
      await addFiles(user, [notesFile, reportFile]);
      await user.click(screen.getByRole('checkbox', { name: 'Select notes.txt' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Remove' }));

      // Assert
      expect(screen.queryByText('notes.txt')).not.toBeInTheDocument();
      expect(screen.getByText('(1 total, 11.0 B)')).toBeInTheDocument();
    });
  });

  describe('when the upload succeeds', () => {
    it('should send each file to its key and show the status view', async () => {
      // Arrange
      const user = userEvent.setup();
      const api = mockS3Api({
        ...baseRoutes,
        [putRoute('docs/notes.txt')]: { status: HTTP_CREATED, body: { key: 'docs/notes.txt' } },
        [putRoute('docs/report.csv')]: { status: HTTP_CREATED, body: { key: 'docs/report.csv' } },
      });
      renderUploadPage();
      await addFiles(user, [notesFile, reportFile]);

      // Act
      await user.click(screen.getByRole('button', { name: 'Upload' }));

      // Assert
      expect(await screen.findByText('Upload succeeded')).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1, name: 'Upload: status' })).toBeInTheDocument();
      expect(screen.getAllByText('Succeeded', { selector: 'tr *' })).toHaveLength(2);
      expect(screen.getByText('2 files, 16.0 B (100.00%)')).toBeInTheDocument();
      expect(screen.getByText('0 files, 0 B (0%)')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'notes.txt' })).toHaveAttribute(
        'href',
        '/s3/buckets/demo/object?prefix=docs%2Fnotes.txt',
      );
      const notesRequest = api.requestsTo(putRoute('docs/notes.txt'))[0];
      expect(notesRequest?.body).toBe(notesFile);
      expect(notesRequest?.contentType).toBe('text/plain');
      expect(api.requestsTo(putRoute('docs/report.csv'))).toHaveLength(1);
    });
  });

  describe('when settings are chosen', () => {
    const aclRoutes: Record<string, MockRoute> = {
      ...baseRoutes,
      [PERMISSIONS_ROUTE]: {
        body: createPermissions({ ownership: { status: 'ok', value: 'BucketOwnerPreferred' } }),
      },
    };

    it('should send the properties with the file and list them afterwards', async () => {
      // Arrange
      const user = userEvent.setup();
      const route = putRoute('docs/notes.txt', {
        storageClass: 'STANDARD_IA',
        encryption: { type: 'AES256', kmsKeyId: null, bucketKeyEnabled: true },
        checksum: { algorithm: 'CRC64NVME', value: 'YWJj' },
        tags: { team: 'storage' },
        metadata: { system: {}, user: { origin: 'form' } },
      });
      const api = mockS3Api({ ...baseRoutes, [route]: { status: HTTP_CREATED, body: {} } });
      renderUploadPage();
      await addFiles(user, [notesFile]);
      await user.click(screen.getByRole('button', { name: 'Properties' }));

      // Act
      await user.click(screen.getByRole('radio', { name: /Standard-IA/ }));
      await user.click(screen.getByRole('radio', { name: 'Specify an encryption key' }));
      await user.type(screen.getByRole('textbox', { name: 'Precalculated value' }), 'YWJj');
      await user.click(screen.getByRole('button', { name: 'Add tag' }));
      await user.type(screen.getByRole('textbox', { name: 'Key' }), 'team');
      await user.type(screen.getByRole('textbox', { name: /^Value/ }), 'storage');
      await user.click(screen.getByRole('button', { name: 'Add metadata' }));
      await chooseUserMetadata(user);
      await user.click(screen.getByRole('button', { name: 'Upload' }));
      await user.click(await screen.findByRole('tab', { name: 'Configuration' }));

      // Assert
      expect(api.requestsTo(route)).toHaveLength(1);
      expect(screen.getByText('Standard-IA')).toBeInTheDocument();
      expect(screen.getByText('x-amz-meta-origin')).toBeInTheDocument();
    });

    it('should offer DSSE-KMS, the AWS managed key and the Bucket Key', async () => {
      // Arrange
      const user = userEvent.setup();
      mockS3Api(baseRoutes);
      renderUploadPage();
      await user.click(await screen.findByRole('button', { name: 'Properties' }));

      // Act
      await user.click(screen.getByRole('radio', { name: 'Specify an encryption key' }));
      await user.click(screen.getByRole('radio', { name: /\(SSE-KMS\)/ }));

      // Assert
      expect(screen.getByRole('radio', { name: /\(DSSE-KMS\)/ })).toBeInTheDocument();
      expect(screen.getByRole('combobox', { name: 'AWS KMS key' })).toHaveValue('alias/aws/s3');
      expect(screen.getByRole('radiogroup', { name: 'Bucket Key' })).toBeInTheDocument();
    });

    it('should open the section whose settings stop the upload', async () => {
      // Arrange
      const user = userEvent.setup();
      const api = mockS3Api(baseRoutes);
      renderUploadPage();
      await addFiles(user, [notesFile, reportFile]);
      const properties = screen.getByRole('button', { name: 'Properties' });
      await user.click(properties);
      await user.type(screen.getByRole('textbox', { name: 'Precalculated value' }), 'YWJj');
      await user.click(properties);

      // Act
      await user.click(screen.getByRole('button', { name: 'Upload' }));

      // Assert
      expect(properties).toHaveAttribute('aria-expanded', 'true');
      expect(
        screen.getByText(
          'A precalculated value works for an upload of one file smaller than 16 MB.',
        ),
      ).toBeInTheDocument();
      expect(api.requests.filter((request) => request.method === 'PUT')).toHaveLength(0);
    });

    it('should ask to acknowledge public-read access', async () => {
      // Arrange
      const user = userEvent.setup();
      const route = putRoute('docs/notes.txt', {
        grants: [
          {
            grantee: 'owner',
            canonicalId: null,
            permissions: ['READ', 'READ_ACP', 'WRITE_ACP'],
          },
          { grantee: 'everyone', canonicalId: null, permissions: ['READ'] },
        ],
      });
      const api = mockS3Api({ ...aclRoutes, [route]: { status: HTTP_CREATED, body: {} } });
      renderUploadPage();
      await addFiles(user, [notesFile]);
      await user.click(screen.getByRole('button', { name: 'Permissions' }));
      await user.click(await screen.findByRole('radio', { name: 'Grant public-read access' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Upload' }));
      const errorText = screen.getByText('Acknowledge the risk before you upload.');
      await user.click(screen.getByRole('checkbox', { name: /^I understand the risk/ }));
      await user.click(screen.getByRole('button', { name: 'Upload' }));

      // Assert
      expect(errorText).toBeDefined();
      expect(await screen.findByText('Upload succeeded')).toBeInTheDocument();
      expect(api.requestsTo(route)).toHaveLength(1);
    });

    it('should not offer ACLs while the bucket owner owns every object', async () => {
      const user = userEvent.setup();
      mockS3Api(baseRoutes);
      renderUploadPage();

      await user.click(await screen.findByRole('button', { name: 'Permissions' }));

      expect(await screen.findByText(/Use bucket policies to control access/)).toBeInTheDocument();
      expect(screen.queryByRole('radiogroup', { name: 'Predefined ACLs' })).toBeNull();
    });
  });

  describe('when the bucket is a directory bucket', () => {
    const bucketName = 'demo--use1-az4--x-s3';
    const directoryUploadPath = `/s3/buckets/${bucketName}/upload`;
    const route = putRoute('notes.txt', { storageClass: 'EXPRESS_ONEZONE' }, bucketName);

    it('should offer only checksums and metadata, as the console does', async () => {
      // Arrange
      const user = userEvent.setup();
      mockS3Api({ ...bucketRoute(bucketName) });
      renderUploadPage(directoryUploadPath);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Properties' }));

      // Assert
      expect(screen.getByText('Specify checksums and metadata.')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Checksums' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Add metadata' })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Server-side encryption' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Permissions' })).not.toBeInTheDocument();
      expect(screen.queryByRole('radio', { name: /Standard-IA/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Add tag' })).not.toBeInTheDocument();
    });

    it('should list neither a Bucket Key nor tags in the configuration of the upload', async () => {
      // Arrange
      const user = userEvent.setup();
      mockS3Api({
        ...bucketRoute(bucketName),
        [route]: { status: HTTP_CREATED, body: { key: 'notes.txt' } },
      });
      renderUploadPage(directoryUploadPath);
      await addFiles(user, [notesFile]);
      await user.click(screen.getByRole('button', { name: 'Upload' }));

      // Act
      await user.click(await screen.findByRole('tab', { name: 'Configuration' }));

      // Assert
      expect(screen.getByText('Express One Zone')).toBeInTheDocument();
      expect(screen.getByText('Default of the bucket')).toBeInTheDocument();
      expect(screen.queryByText('Bucket Key')).not.toBeInTheDocument();
      expect(screen.queryByRole('table', { name: 'Tags' })).not.toBeInTheDocument();
    });

    it('should upload in the storage class of the bucket', async () => {
      // Arrange
      const user = userEvent.setup();
      const api = mockS3Api({
        ...bucketRoute(bucketName),
        [route]: { status: HTTP_CREATED, body: { key: 'notes.txt' } },
      });
      renderUploadPage(directoryUploadPath);
      await addFiles(user, [notesFile]);

      // Act
      await user.click(screen.getByRole('button', { name: 'Upload' }));

      // Assert
      expect(await screen.findByText('Upload succeeded')).toBeInTheDocument();
      expect(api.requestsTo(route)).toHaveLength(1);
    });
  });

  describe('when a file fails to upload', () => {
    it('should mark that file as failed with the error and report the failure', async () => {
      // Arrange
      const user = userEvent.setup();
      mockS3Api({
        ...baseRoutes,
        [putRoute('docs/notes.txt')]: { status: HTTP_CREATED, body: { key: 'docs/notes.txt' } },
        [putRoute('docs/report.csv')]: {
          status: HTTP_FORBIDDEN,
          body: errorBody('AccessDenied', 'Access Denied'),
        },
      });
      renderUploadPage();
      await addFiles(user, [notesFile, reportFile]);

      // Act
      await user.click(screen.getByRole('button', { name: 'Upload' }));

      // Assert
      expect(await screen.findByText('Upload failed')).toBeInTheDocument();
      const failedRow = findRow('report.csv');
      expect(within(failedRow).getByText('Failed')).toBeInTheDocument();
      expect(within(failedRow).getByText('Access Denied')).toBeInTheDocument();
      expect(within(findRow('notes.txt')).getByText('Succeeded')).toBeInTheDocument();
      expect(screen.getByText('1 file, 5.0 B (31.25%)')).toBeInTheDocument();
      expect(screen.getByText('1 file, 11.0 B (68.75%)')).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'report.csv' })).not.toBeInTheDocument();
    });
  });
});
