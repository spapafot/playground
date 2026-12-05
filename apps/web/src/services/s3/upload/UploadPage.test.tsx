import Flashbar from '@cloudscape-design/components/flashbar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { NotificationsProvider, useNotificationItems } from '../../../shell/notifications';
import { errorBody } from '../../../test/test-utils';
import { s3Paths } from '../s3-paths';
import { bucketRoute, mockS3Api, type MockRoute } from '../s3-test-utils';
import { UploadPage } from './UploadPage';

const UPLOAD_PATH = '/s3/buckets/demo/upload?prefix=docs%2F';
const HTTP_CREATED = 201;
const HTTP_FORBIDDEN = 403;

const notesFile = new File(['hello'], 'notes.txt', { type: 'text/plain' });
const reportFile = new File(['second file'], 'report.csv', { type: 'text/csv' });

function putRoute(key: string): string {
  return `PUT /api/s3/buckets/demo/object?key=${encodeURIComponent(key)}`;
}

const baseRoutes: Record<string, MockRoute> = {
  ...bucketRoute('demo'),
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
function renderUploadPage(): void {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={[UPLOAD_PATH]}>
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

function findRow(name: string): HTMLElement {
  const row = screen.getByText(name).closest('tr');
  if (!row) {
    throw new Error(`No table row for ${name}`);
  }
  return row;
}

describe('UploadPage', () => {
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
