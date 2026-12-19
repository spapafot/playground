import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import * as download from '../../../utils/download-text-file';
import { credentialReportFileName } from './CredentialReportPage';

const REPORT_URL = '/api/iam/credential-report';
const GENERATED = '2026-12-19T09:00:00.000Z';
const CSV = 'user,arn\n<root_account>,arn:aws:iam::000000000000:root';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('CredentialReportPage', () => {
  it('should download the report as a CSV file', async () => {
    // Arrange
    const user = userEvent.setup();
    const downloadSpy = vi.spyOn(download, 'downloadTextFile').mockImplementation(() => undefined);
    const fetchMock = mockApi({
      [`POST ${REPORT_URL}`]: { body: { report: { generatedTime: GENERATED, content: CSV } } },
    });
    renderApp('/iam/credential-report');

    // Act
    await user.click(await screen.findByRole('button', { name: 'Download credentials report' }));

    // Assert
    expect(await screen.findByText(/^Report generated/)).toBeVisible();
    expect(downloadSpy).toHaveBeenCalledWith(
      'status_reports_2026-12-19T09_00_00.csv',
      CSV,
      'text/csv',
    );
    expect(getRequestBodies(fetchMock, 'POST', REPORT_URL)).toHaveLength(1);
  });

  it('should report a report that is not ready yet', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [`POST ${REPORT_URL}`]: {
        status: 409,
        body: errorBody(
          'CONFLICT',
          'The credential report is still being generated. Try again in a moment.',
        ),
      },
    });
    renderApp('/iam/credential-report');

    // Act
    await user.click(await screen.findByRole('button', { name: 'Download credentials report' }));

    // Assert
    expect(await screen.findByText('Failed to download the credential report')).toBeVisible();
  });

  it('should name the file after the time the report was generated', () => {
    expect(credentialReportFileName(GENERATED)).toBe('status_reports_2026-12-19T09_00_00.csv');
  });
});
