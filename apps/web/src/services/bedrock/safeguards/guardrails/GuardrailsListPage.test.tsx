import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  GUARDRAIL_API,
  GUARDRAIL_ID,
  GUARDRAILS_API,
  guardrail,
  guardrailSummary,
} from '../safeguards-test-data';

const LIST_PATH = '/bedrock/guardrails';

function getRowOf(name: string): HTMLElement {
  const row = screen.getByRole('link', { name }).closest('tr');
  if (!row) throw new Error(`No table row for ${name}`);
  return row;
}

describe('GuardrailsListPage', () => {
  describe('when the emulator has guardrails', () => {
    it('should list each guardrail with its status and description', async () => {
      // Arrange
      mockApi({
        [GUARDRAILS_API]: {
          body: {
            guardrails: [
              guardrailSummary(),
              guardrailSummary({ id: 'zzz123zzz456', name: 'other', description: null }),
            ],
          },
        },
      });

      // Act
      renderApp(LIST_PATH);

      // Assert
      expect(await screen.findByRole('link', { name: 'lc-guardrail' })).toHaveAttribute(
        'href',
        `/bedrock/guardrails/${GUARDRAIL_ID}`,
      );
      const row = within(getRowOf('lc-guardrail'));
      expect(row.getByText('Ready')).toBeInTheDocument();
      expect(row.getByText('Blocks investment advice')).toBeInTheDocument();
      expect(within(getRowOf('other')).getByText('-')).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 2, name: /Guardrails/ })).toHaveTextContent(
        '(2)',
      );
      expect(screen.getByText('Test a guardrail')).toBeInTheDocument();
      expect(
        screen.getByRole('columnheader', { name: /Creation time \(UTC[+-]\d\d:\d\d\)/ }),
      ).toBeInTheDocument();
      expect(
        screen.queryByText('Account-level enforcement configurations'),
      ).not.toBeInTheDocument();
    });

    it('should filter the list by name', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [GUARDRAILS_API]: {
          body: {
            guardrails: [
              guardrailSummary(),
              guardrailSummary({ id: 'zzz123zzz456', name: 'other' }),
            ],
          },
        },
      });
      renderApp(LIST_PATH);
      await screen.findByRole('link', { name: 'lc-guardrail' });

      // Act
      await user.type(screen.getByPlaceholderText('Find guardrail'), 'other');

      // Assert
      expect(screen.getByRole('link', { name: 'other' })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'lc-guardrail' })).not.toBeInTheDocument();
    });

    it('should delete the selected guardrail after the typed confirmation', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [GUARDRAILS_API]: { body: { guardrails: [guardrailSummary()] } },
        [`DELETE ${GUARDRAIL_API}`]: { status: 204 },
      });
      renderApp(LIST_PATH);
      await user.click(await screen.findByRole('radio', { name: 'Select lc-guardrail' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = await screen.findByRole('dialog', { name: 'Delete guardrail?' });
      await user.type(within(dialog).getByRole('textbox'), 'delete');
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('Guardrail lc-guardrail deleted.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'DELETE', GUARDRAIL_API)).toHaveLength(1);
    });

    it('should open the edit wizard of the selected guardrail', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [GUARDRAILS_API]: { body: { guardrails: [guardrailSummary()] } },
        [GUARDRAIL_API]: { body: { guardrail: guardrail() } },
      });
      renderApp(LIST_PATH);
      await user.click(await screen.findByRole('radio', { name: 'Select lc-guardrail' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Edit' }));

      // Assert
      expect(await screen.findByPlaceholderText('Enter name')).toHaveValue('lc-guardrail');
    });
  });

  describe('when the emulator has no guardrails', () => {
    it('should show the empty state and open the wizard from it', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ [GUARDRAILS_API]: { body: { guardrails: [] } } });
      renderApp(LIST_PATH);
      expect(await screen.findByText('No guardrails to display')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Edit' })).toBeDisabled();

      // Act
      const createButtons = screen.getAllByRole('button', { name: 'Create guardrail' });
      await user.click(createButtons[createButtons.length - 1] as HTMLElement);

      // Assert
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Provide guardrail details' }),
      ).toBeInTheDocument();
    });
  });
});
