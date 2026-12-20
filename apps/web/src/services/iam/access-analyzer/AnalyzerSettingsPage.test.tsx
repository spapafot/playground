import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  ANALYZERS_URL,
  analyzerUrl,
  createAnalyzer,
  EXTERNAL_ANALYZER,
} from './access-analyzer-test-data';

describe('AnalyzerSettingsPage', () => {
  it('should list the analyzers of every type with their analysis and zone of trust', async () => {
    // Arrange
    mockApi({
      [ANALYZERS_URL]: {
        body: {
          analyzers: [
            createAnalyzer(),
            createAnalyzer({ name: 'unused-analyzer', type: 'ACCOUNT_UNUSED_ACCESS' }),
            createAnalyzer({ name: 'org-analyzer', type: 'ORGANIZATION' }),
          ],
        },
      },
    });

    // Act
    renderApp('/iam/access-analyzer/analyzers');

    // Assert
    const unusedRow = (await screen.findByRole('link', { name: 'unused-analyzer' })).closest('tr');
    expect(within(unusedRow as HTMLElement).getByText('Unused access')).toBeVisible();
    const orgRow = screen.getByRole('link', { name: 'org-analyzer' }).closest('tr');
    expect(within(orgRow as HTMLElement).getByText('Current organization')).toBeVisible();
    expect(screen.getByRole('heading', { name: /Analyzers/ })).toHaveTextContent('(3)');
  });

  it('should create an external access analyzer with tags and open it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`POST ${ANALYZERS_URL}`]: { status: 201, body: { analyzer: createAnalyzer() } },
      [analyzerUrl(EXTERNAL_ANALYZER)]: { body: { analyzer: createAnalyzer() } },
      [`${analyzerUrl(EXTERNAL_ANALYZER)}/archive-rules`]: { body: { archiveRules: [] } },
    });
    renderApp('/iam/access-analyzer/analyzers/create');
    const nameInput = await screen.findByRole('textbox', { name: 'Name' });
    expect((nameInput as HTMLInputElement).value).toMatch(/^ExternalAccess-ConsoleAnalyzer-/);

    // Act
    await user.clear(nameInput);
    await user.type(nameInput, EXTERNAL_ANALYZER);
    await user.click(screen.getByRole('button', { name: 'Add new tag' }));
    await user.type(screen.getByRole('textbox', { name: 'Key' }), 'team');
    await user.type(screen.getByRole('textbox', { name: /^Value/ }), 'security');
    await user.click(screen.getByRole('button', { name: 'Create analyzer' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', ANALYZERS_URL)).toEqual([
        { name: EXTERNAL_ANALYZER, type: 'ACCOUNT', tags: { team: 'security' } },
      ]),
    );
    expect(await screen.findByText(`Analyzer ${EXTERNAL_ANALYZER} created.`)).toBeVisible();
    expect(await screen.findByRole('heading', { level: 1, name: EXTERNAL_ANALYZER })).toBeVisible();
  });

  it('should not offer unused or internal access analysis', async () => {
    // Act
    mockApi({});
    renderApp('/iam/access-analyzer/analyzers/create');

    // Assert
    expect(await screen.findByRole('radio', { name: 'Current account' })).toBeChecked();
    expect(screen.getAllByRole('radio')).toHaveLength(2);
    expect(screen.queryByText(/Unused access/)).not.toBeInTheDocument();
  });

  it('should show a taken name on the Name field', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [`POST ${ANALYZERS_URL}`]: {
        status: 409,
        body: errorBody('ConflictException', `Analyzer ${EXTERNAL_ANALYZER} already exists`),
      },
    });
    renderApp('/iam/access-analyzer/analyzers/create');
    const nameInput = await screen.findByRole('textbox', { name: 'Name' });

    // Act
    await user.clear(nameInput);
    await user.type(nameInput, EXTERNAL_ANALYZER);
    await user.click(screen.getByRole('button', { name: 'Create analyzer' }));

    // Assert
    expect(await screen.findByText(`Analyzer ${EXTERNAL_ANALYZER} already exists`)).toBeVisible();
  });
});
