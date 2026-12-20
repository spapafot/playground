import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  ANALYZERS_URL,
  analyzerUrl,
  createAnalyzer,
  createFinding,
  EXTERNAL_ANALYZER,
  FINDING_ID,
} from './access-analyzer-test-data';

const FINDINGS_URL = `${analyzerUrl(EXTERNAL_ANALYZER)}/findings`;

describe('ResourceAnalysisPage', () => {
  it('should show the active findings of the external access analyzer', async () => {
    // Arrange
    mockApi({
      [ANALYZERS_URL]: {
        body: {
          analyzers: [
            createAnalyzer({ name: 'unused-analyzer', type: 'ACCOUNT_UNUSED_ACCESS' }),
            createAnalyzer(),
          ],
        },
      },
      [`${FINDINGS_URL}?status=ACTIVE`]: { body: { findings: [createFinding()] } },
    });

    // Act
    renderApp('/iam/access-analyzer/findings');

    // Assert
    const row = (await screen.findByRole('link', { name: FINDING_ID })).closest('tr');
    expect(within(row as HTMLElement).getByText('AWS: 111122223333')).toBeVisible();
    expect(within(row as HTMLElement).getByText('Active')).toBeVisible();
    expect(screen.getByText(EXTERNAL_ANALYZER)).toBeVisible();
  });

  it('should load the archived findings when Archived is chosen', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [ANALYZERS_URL]: { body: { analyzers: [createAnalyzer()] } },
      [`${FINDINGS_URL}?status=ACTIVE`]: { body: { findings: [] } },
      [`${FINDINGS_URL}?status=ARCHIVED`]: {
        body: { findings: [createFinding({ status: 'ARCHIVED' })] },
      },
    });
    renderApp('/iam/access-analyzer/findings');
    expect(await screen.findByText('No findings')).toBeVisible();

    // Act
    await user.click(screen.getByRole('button', { name: 'Archived' }));

    // Assert
    const row = (await screen.findByRole('link', { name: FINDING_ID })).closest('tr');
    expect(within(row as HTMLElement).getByText('Archived')).toBeVisible();
  });

  it('should offer to create an analyzer when no analyzer has external access analysis', async () => {
    // Act
    mockApi({
      [ANALYZERS_URL]: {
        body: { analyzers: [createAnalyzer({ name: 'unused', type: 'ACCOUNT_UNUSED_ACCESS' })] },
      },
    });
    renderApp('/iam/access-analyzer/findings');

    // Assert
    expect(await screen.findByText('No analyzer with external access analysis')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Create analyzer' })).toBeVisible();
  });
});

describe('Access Analyzer side nav group', () => {
  it('should open Resource analysis from its own link', async () => {
    // Arrange
    mockApi({ [ANALYZERS_URL]: { body: { analyzers: [] } } });

    // Act
    renderApp('/iam/access-analyzer');

    // Assert
    expect(await screen.findByText('No analyzer with external access analysis')).toBeVisible();
  });
});

describe('FindingDetailPage', () => {
  it('should show the finding and rescan its resource', async () => {
    // Arrange
    const user = userEvent.setup();
    const rescanUrl = `${FINDINGS_URL}/${FINDING_ID}/rescan`;
    const fetchMock = mockApi({
      [`${FINDINGS_URL}/${FINDING_ID}`]: {
        body: { finding: createFinding({ isPublic: true, principal: { AWS: '*' } }) },
      },
      [`POST ${rescanUrl}`]: { status: 204 },
    });
    renderApp(`/iam/access-analyzer/findings/${EXTERNAL_ANALYZER}/${FINDING_ID}`);
    expect(await screen.findByText('AWS: All principals (*)')).toBeVisible();

    // Act
    await user.click(screen.getByRole('button', { name: 'Rescan' }));

    // Assert
    await waitFor(() => expect(getRequestBodies(fetchMock, 'POST', rescanUrl)).toHaveLength(1));
    expect(
      await screen.findByText(`The resource of finding ${FINDING_ID} was analyzed again.`),
    ).toBeVisible();
  });

  it('should show the not-found state for a finding that does not exist', async () => {
    // Act
    mockApi({});
    renderApp(`/iam/access-analyzer/findings/${EXTERNAL_ANALYZER}/missing`);

    // Assert
    expect(await screen.findByText('Finding not found')).toBeVisible();
  });
});
