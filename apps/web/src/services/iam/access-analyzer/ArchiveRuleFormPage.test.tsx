import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  analyzerUrl,
  createAnalyzer,
  createArchiveRule,
  EXTERNAL_ANALYZER,
} from './access-analyzer-test-data';

const RULES_URL = `${analyzerUrl(EXTERNAL_ANALYZER)}/archive-rules`;
const CREATE_PATH = `/iam/access-analyzer/analyzers/${EXTERNAL_ANALYZER}/archive-rules/create`;

function analyzerPageMocks() {
  return {
    [analyzerUrl(EXTERNAL_ANALYZER)]: { body: { analyzer: createAnalyzer() } },
    [RULES_URL]: { body: { archiveRules: [createArchiveRule()] } },
  };
}

async function chooseOption(label: string, option: string) {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: new RegExp(label) }));
  await user.click(await screen.findByRole('option', { name: option }));
}

describe('ArchiveRuleFormPage', () => {
  it('should create a rule and archive the active findings it matches', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...analyzerPageMocks(),
      [`POST ${RULES_URL}`]: { status: 201, body: { archiveRule: createArchiveRule() } },
    });
    renderApp(CREATE_PATH);

    // Act
    await user.type(await screen.findByRole('textbox', { name: /Rule name/ }), 'trusted-account');
    await chooseOption('Property 1', 'AWS account');
    await user.type(screen.getByRole('textbox', { name: 'Value 1' }), '111122223333, 444455556666');
    await user.click(screen.getByRole('button', { name: 'Create and archive active findings' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', RULES_URL)).toEqual([
        {
          ruleName: 'trusted-account',
          criteria: [
            { key: 'principal.AWS', operator: 'eq', values: ['111122223333', '444455556666'] },
          ],
          archiveActiveFindings: true,
        },
      ]),
    );
    expect(
      await screen.findByText(
        'Archive rule trusted-account created. Active findings that match it are archived.',
      ),
    ).toBeVisible();
  });

  it('should create a rule without archiving when Create rule is chosen', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...analyzerPageMocks(),
      [`POST ${RULES_URL}`]: { status: 201, body: { archiveRule: createArchiveRule() } },
    });
    renderApp(CREATE_PATH);

    // Act
    await user.type(await screen.findByRole('textbox', { name: /Rule name/ }), 'public');
    await chooseOption('Property 1', 'Public access');
    await user.type(screen.getByRole('textbox', { name: 'Value 1' }), 'true');
    await user.click(screen.getByRole('button', { name: 'Create rule' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', RULES_URL)).toEqual([
        {
          ruleName: 'public',
          criteria: [{ key: 'isPublic', operator: 'eq', values: ['true'] }],
          archiveActiveFindings: false,
        },
      ]),
    );
    expect(await screen.findByText('Archive rule public created.')).toBeVisible();
  });

  it('should explain a missing name, property and value before sending', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({});
    renderApp(CREATE_PATH);

    // Act
    await user.click(
      await screen.findByRole('button', { name: 'Create and archive active findings' }),
    );

    // Assert
    expect(await screen.findByText('Enter the rule name.')).toBeVisible();
    expect(screen.getByText('Choose a property.')).toBeVisible();
    expect(screen.getByText('Enter a value.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', RULES_URL)).toEqual([]);
  });

  it('should show a taken rule name on the Rule name field', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [`POST ${RULES_URL}`]: {
        status: 409,
        body: errorBody('ConflictException', 'Archive rule trusted-account already exists'),
      },
    });
    renderApp(CREATE_PATH);

    // Act
    await user.type(await screen.findByRole('textbox', { name: /Rule name/ }), 'trusted-account');
    await chooseOption('Property 1', 'Resource type');
    await user.type(screen.getByRole('textbox', { name: 'Value 1' }), 'AWS::IAM::Role');
    await user.click(screen.getByRole('button', { name: 'Create rule' }));

    // Assert
    expect(await screen.findByText('Archive rule trusted-account already exists')).toBeVisible();
  });

  it('should edit the criteria of an existing rule', async () => {
    // Arrange
    const user = userEvent.setup();
    const ruleUrl = `${RULES_URL}/trusted-account`;
    const fetchMock = mockApi({
      ...analyzerPageMocks(),
      [ruleUrl]: { body: { archiveRule: createArchiveRule() } },
      [`PUT ${ruleUrl}`]: { status: 204 },
    });
    renderApp(
      `/iam/access-analyzer/analyzers/${EXTERNAL_ANALYZER}/archive-rules/trusted-account/edit`,
    );
    const value = await screen.findByRole('textbox', { name: 'Value 1' });
    expect(value).toHaveValue('111122223333');

    // Act
    await chooseOption('Operator 1', 'does not equal');
    await user.click(screen.getByRole('button', { name: 'Save rule' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PUT', ruleUrl)).toEqual([
        {
          criteria: [{ key: 'principal.AWS', operator: 'neq', values: ['111122223333'] }],
          archiveActiveFindings: false,
          loaded: { criteria: createArchiveRule().criteria },
        },
      ]),
    );
    expect(await screen.findByText('Archive rule trusted-account saved.')).toBeVisible();
  });
});
