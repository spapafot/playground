import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  analyzerUrl,
  createAnalyzer,
  createArchiveRule,
  EXTERNAL_ANALYZER,
} from './access-analyzer-test-data';

const RULES_URL = `${analyzerUrl(EXTERNAL_ANALYZER)}/archive-rules`;

describe('AnalyzerDetailPage', () => {
  it('should show the analyzer details and its archive rules with their criteria', async () => {
    // Arrange
    mockApi({
      [analyzerUrl(EXTERNAL_ANALYZER)]: { body: { analyzer: createAnalyzer() } },
      [RULES_URL]: { body: { archiveRules: [createArchiveRule()] } },
    });

    // Act
    renderApp(`/iam/access-analyzer/analyzers/${EXTERNAL_ANALYZER}`);

    // Assert
    expect(await screen.findByText('AWS account equals 111122223333')).toBeVisible();
    expect(screen.getByText('External access')).toBeVisible();
    expect(screen.getByText('Current account')).toBeVisible();
    expect(screen.getByRole('button', { name: 'View findings' })).toBeVisible();
  });

  it('should apply the selected archive rule to the active findings', async () => {
    // Arrange
    const user = userEvent.setup();
    const applyUrl = `${RULES_URL}/trusted-account/apply`;
    const fetchMock = mockApi({
      [analyzerUrl(EXTERNAL_ANALYZER)]: { body: { analyzer: createAnalyzer() } },
      [RULES_URL]: { body: { archiveRules: [createArchiveRule()] } },
      [`POST ${applyUrl}`]: { status: 204 },
    });
    renderApp(`/iam/access-analyzer/analyzers/${EXTERNAL_ANALYZER}`);

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Select trusted-account' }));
    await user.click(screen.getByRole('button', { name: 'Apply rule' }));

    // Assert
    await waitFor(() => expect(getRequestBodies(fetchMock, 'POST', applyUrl)).toHaveLength(1));
    expect(
      await screen.findByText(
        'Archive rule trusted-account applied. Active findings that match it are archived.',
      ),
    ).toBeVisible();
  });

  it('should show only tags for an analyzer whose findings the console cannot show', async () => {
    // Act
    mockApi({
      [analyzerUrl('unused')]: {
        body: { analyzer: createAnalyzer({ name: 'unused', type: 'ACCOUNT_UNUSED_ACCESS' }) },
      },
    });
    renderApp('/iam/access-analyzer/analyzers/unused');

    // Assert
    expect(await screen.findByText('Unused access')).toBeVisible();
    expect(screen.getByRole('tab', { name: 'Tags' })).toBeVisible();
    expect(screen.queryByRole('tab', { name: 'Archive rules' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'View findings' })).not.toBeInTheDocument();
  });

  it('should delete the analyzer and go back to Analyzer settings', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [analyzerUrl(EXTERNAL_ANALYZER)]: { body: { analyzer: createAnalyzer() } },
      [`DELETE ${analyzerUrl(EXTERNAL_ANALYZER)}`]: { status: 204 },
      '/api/iam/access-analyzer/analyzers': { body: { analyzers: [] } },
    });
    // On the Tags tab, so the archive rules table's Delete is not on the page
    renderApp(`/iam/access-analyzer/analyzers/${EXTERNAL_ANALYZER}?tab=tags`);
    await screen.findByRole('heading', { level: 1, name: EXTERNAL_ANALYZER });

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'DELETE', analyzerUrl(EXTERNAL_ANALYZER))).toHaveLength(1),
    );
    expect(await screen.findByText(`Analyzer ${EXTERNAL_ANALYZER} was deleted.`)).toBeVisible();
    expect(await screen.findByText('No analyzers')).toBeVisible();
  });

  it('should show the not-found state for an analyzer that does not exist', async () => {
    // Act
    mockApi({});
    renderApp('/iam/access-analyzer/analyzers/missing');

    // Assert
    expect(await screen.findByText('Analyzer not found')).toBeVisible();
  });
});
