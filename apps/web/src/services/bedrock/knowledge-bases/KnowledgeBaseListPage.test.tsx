import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { KB_API, KB_ID, knowledgeBaseSummary } from './knowledge-bases-test-data';

const LIST_PATH = '/bedrock/knowledge-bases';

function getRowOf(name: string): HTMLElement {
  const row = screen.getByRole('link', { name }).closest('tr');
  if (!row) throw new Error(`No table row for ${name}`);
  return row;
}

describe('KnowledgeBaseListPage', () => {
  describe('when the emulator has knowledge bases', () => {
    it('should list each Knowledge Base with its status, type, data sources and warnings', async () => {
      // Arrange
      mockApi({
        [KB_API]: {
          body: {
            knowledgeBases: [
              knowledgeBaseSummary(),
              knowledgeBaseSummary({
                id: 'KB22222222',
                name: 'lc-kb-new',
                status: 'FAILED',
                dataSourceCount: 0,
                lastSyncedAt: null,
                lastSyncWarningCount: null,
              }),
            ],
          },
        },
      });

      // Act
      renderApp(LIST_PATH);

      // Assert
      expect(await screen.findByRole('link', { name: 'lc-kb' })).toHaveAttribute(
        'href',
        `/bedrock/knowledge-bases/${KB_ID}`,
      );
      const row = within(getRowOf('lc-kb'));
      expect(row.getByText('Active')).toBeInTheDocument();
      expect(row.getByText('Managed')).toBeInTheDocument();
      expect(row.getByText('1')).toBeInTheDocument();
      const newRow = within(getRowOf('lc-kb-new'));
      expect(newRow.getByText('Failed')).toBeInTheDocument();
      expect(newRow.getAllByText('-')).toHaveLength(2);
      expect(
        screen.getByRole('heading', { level: 2, name: /Knowledge Bases \(KB\)/ }),
      ).toHaveTextContent('(2)');
      expect(screen.getByRole('heading', { level: 2, name: /How it works/ })).toBeInTheDocument();
      expect(screen.getByText('1. Create a KB')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Test' })).not.toBeInTheDocument();
    });

    it('should filter the list by name', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [KB_API]: {
          body: {
            knowledgeBases: [
              knowledgeBaseSummary(),
              knowledgeBaseSummary({ id: 'KB22222222', name: 'other-kb' }),
            ],
          },
        },
      });
      renderApp(LIST_PATH);
      await screen.findByRole('link', { name: 'lc-kb' });

      // Act
      await user.type(screen.getByPlaceholderText('Find KB'), 'other');

      // Assert
      expect(screen.getByRole('link', { name: 'other-kb' })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'lc-kb' })).not.toBeInTheDocument();
    });

    it('should delete the selected Knowledge Base after the typed confirmation', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [KB_API]: { body: { knowledgeBases: [knowledgeBaseSummary()] } },
        [`DELETE ${KB_API}/${KB_ID}`]: { status: 204 },
      });
      renderApp(LIST_PATH);
      await user.click(await screen.findByRole('checkbox', { name: 'Select lc-kb' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'More actions' }));
      await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
      const dialog = await screen.findByRole('dialog', { name: 'Delete Knowledge Base?' });
      await user.type(within(dialog).getByRole('textbox'), 'delete');
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('Knowledge Base lc-kb is being deleted.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'DELETE', `${KB_API}/${KB_ID}`)).toHaveLength(1);
    });

    it('should offer Edit only while one Knowledge Base is selected', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [KB_API]: {
          body: {
            knowledgeBases: [
              knowledgeBaseSummary(),
              knowledgeBaseSummary({ id: 'KB22222222', name: 'other-kb' }),
            ],
          },
        },
      });
      renderApp(LIST_PATH);
      await user.click(await screen.findByRole('checkbox', { name: 'Select lc-kb' }));
      await user.click(screen.getByRole('checkbox', { name: 'Select other-kb' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'More actions' }));

      // Assert
      expect(screen.getByRole('menuitem', { name: 'Edit' })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
      expect(screen.getByRole('menuitem', { name: 'Delete' })).not.toHaveAttribute(
        'aria-disabled',
        'true',
      );
    });
  });

  describe('when the emulator has no knowledge bases', () => {
    it('should open the wizard for a vector store from the Create menu', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ [KB_API]: { body: { knowledgeBases: [] } } });
      renderApp(LIST_PATH);
      await screen.findByText('No Knowledge Base to display');
      const menus = screen.getAllByRole('button', { name: 'More Knowledge Base types' });

      // Act
      await user.click(menus[0] as HTMLElement);
      await user.click(await screen.findByRole('menuitem', { name: /Unstructured Vector Store/ }));

      // Assert
      expect(
        await screen.findByRole('heading', { name: 'Provide Knowledge Base details' }),
      ).toBeInTheDocument();
    });

    it('should show the empty state and open the create form from it', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ [KB_API]: { body: { knowledgeBases: [] } } });
      renderApp(LIST_PATH);
      expect(await screen.findByText('No Knowledge Base to display')).toBeInTheDocument();

      // Act
      const createButtons = screen.getAllByRole('button', { name: 'Create Managed KB' });
      await user.click(createButtons[createButtons.length - 1] as HTMLElement);

      // Assert
      expect(
        await screen.findByRole('heading', {
          level: 1,
          name: 'Create Managed Knowledge Base (KB)',
        }),
      ).toBeInTheDocument();
    });
  });
});
