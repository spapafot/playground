import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  GUARDRAIL_API,
  GUARDRAIL_ID,
  GUARDRAILS_API,
  POLICIES_API,
  guardrail,
  guardrailSummary,
} from '../safeguards-test-data';

const DETAILS_PATH = `/bedrock/guardrails/${GUARDRAIL_ID}`;
const APPLY_API = `${GUARDRAIL_API}/apply`;
const VERSIONS_API = `${GUARDRAIL_API}/versions`;

function mockDetailsApi(routes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [`GET ${GUARDRAIL_API}`]: { body: { guardrail: guardrail() } },
    [`GET ${VERSIONS_API}`]: {
      body: { versions: [guardrailSummary({ version: '1', description: 'First version' })] },
    },
    [`${GUARDRAIL_API}/tags`]: { body: { tags: { team: 'lc' } } },
    [POLICIES_API]: { body: { policies: [] } },
    ...routes,
  });
}

describe('GuardrailDetailsPage', () => {
  it('should show the overview, every policy section, the versions and the tags', async () => {
    // Arrange
    mockDetailsApi();

    // Act
    renderApp(DETAILS_PATH);

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'lc-guardrail' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Guardrail overview' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Violence' })).toBeInTheDocument();
    expect(screen.getByRole('rowheader', { name: 'Investment advice' })).toBeInTheDocument();
    expect(screen.getByText('flibbertigibbet')).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Mask' })).toBeInTheDocument();
    expect(screen.getAllByText('Not configured')).toHaveLength(2);
    expect(await screen.findByRole('cell', { name: 'First version' })).toBeInTheDocument();
    expect(await screen.findByText('team')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: /Grounding source/ })).not.toBeInTheDocument();
  });

  it('should test a prompt and show the action, the output and the assessments', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailsApi({
      [`POST ${APPLY_API}`]: {
        body: {
          result: {
            action: 'GUARDRAIL_INTERVENED',
            actionReason: 'Guardrail blocked.',
            outputs: ['Contact me at {EMAIL}.'],
            findings: [
              {
                policy: 'SENSITIVE_INFORMATION',
                type: 'EMAIL',
                name: null,
                match: 'jane@example.com',
                action: 'ANONYMIZED',
                detected: true,
                confidence: null,
                filterStrength: null,
                score: null,
                threshold: null,
              },
            ],
          },
        },
      },
    });
    renderApp(DETAILS_PATH);
    await user.type(
      await screen.findByRole('textbox', { name: 'Text to test' }),
      'Contact me at jane@example.com.',
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Run' }));

    // Assert
    expect(await screen.findByText('Intervened')).toBeInTheDocument();
    expect(screen.getByText('Contact me at {EMAIL}.')).toBeInTheDocument();
    const assessments = within(screen.getByRole('table', { name: 'Assessments' }));
    expect(assessments.getByRole('cell', { name: 'jane@example.com' })).toBeInTheDocument();
    expect(assessments.getByRole('cell', { name: 'Masked' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', APPLY_API)).toEqual([
      { source: 'INPUT', version: 'DRAFT', text: 'Contact me at jane@example.com.' },
    ]);
  });

  it('should ask for a grounding source and a query when the guardrail checks grounding', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailsApi({
      [`GET ${GUARDRAIL_API}`]: {
        body: {
          guardrail: guardrail({
            contextualGrounding: { groundingThreshold: 0.7, relevanceThreshold: null },
          }),
        },
      },
      [`POST ${APPLY_API}`]: {
        body: { result: { action: 'NONE', actionReason: null, outputs: [], findings: [] } },
      },
    });
    renderApp(DETAILS_PATH);
    await user.type(
      await screen.findByRole('textbox', { name: 'Text to test' }),
      'The sky is blue.',
    );
    await user.click(screen.getByRole('button', { name: 'Run' }));
    expect(await screen.findByText('Enter the grounding source.')).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('radio', { name: /Model response/ }));
    await user.type(screen.getByRole('textbox', { name: /Grounding source/ }), 'The sky is blue.');
    await user.type(screen.getByRole('textbox', { name: /Query/ }), 'What colour is the sky?');
    await user.click(screen.getByRole('button', { name: 'Run' }));

    // Assert
    expect(await screen.findByText('No action')).toBeInTheDocument();
    expect(screen.getByText('No policy found anything in the text.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', APPLY_API)).toEqual([
      {
        source: 'OUTPUT',
        version: 'DRAFT',
        text: 'The sky is blue.',
        groundingSource: 'The sky is blue.',
        query: 'What colour is the sky?',
      },
    ]);
  });

  it('should create a version with its description', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailsApi({
      [`POST ${VERSIONS_API}`]: {
        status: 201,
        body: { version: guardrailSummary({ version: '2', description: 'Second' }) },
      },
    });
    renderApp(DETAILS_PATH);
    await user.click(await screen.findByRole('button', { name: 'Create version' }));
    const dialog = await screen.findByRole('dialog', { name: 'Create version' });

    // Act
    await user.type(within(dialog).getByRole('textbox', { name: /Description/ }), 'Second');
    await user.click(within(dialog).getByRole('button', { name: 'Create version' }));

    // Assert
    expect(await screen.findByText('Version 2 of lc-guardrail created.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', VERSIONS_API)).toEqual([{ description: 'Second' }]);
  });

  it('should delete the selected version', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    const fetchMock = mockDetailsApi({
      [`GET ${VERSIONS_API}`]: () => ({
        body: { versions: isDeleted ? [] : [guardrailSummary({ version: '1' })] },
      }),
      [`DELETE ${VERSIONS_API}/1`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(DETAILS_PATH);
    await user.click(await screen.findByRole('radio', { name: 'Select Version 1' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete version' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete version 1?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Version 1 of lc-guardrail deleted.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', `${VERSIONS_API}/1`)).toHaveLength(1);
  });

  it('should show the not found state for a missing guardrail', async () => {
    // Arrange
    mockApi({
      [GUARDRAIL_API]: { status: 404, body: errorBody('ResourceNotFoundException', 'Missing') },
    });

    // Act
    renderApp(DETAILS_PATH);

    // Assert
    expect(await screen.findByText('Guardrail not found')).toBeInTheDocument();
  });
});

describe('EditGuardrailPage', () => {
  it('should open the asked step with the draft values and replace the draft', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailsApi({
      [`PUT ${GUARDRAIL_API}`]: { body: { guardrail: guardrail() } },
      [GUARDRAILS_API]: { body: { guardrails: [] } },
    });
    renderApp(`${DETAILS_PATH}/edit?step=3`);
    expect(
      await screen.findByRole('heading', { level: 1, name: /^Add word filters/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Word or phrase 1' })).toHaveValue(
      'flibbertigibbet',
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    await user.click(screen.getByRole('button', { name: 'Skip to Review and save' }));
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Guardrail lc-guardrail updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', GUARDRAIL_API)).toEqual([
      {
        name: 'lc-guardrail',
        description: 'Blocks investment advice',
        blockedInputMessaging: 'Sorry, the model cannot answer this question.',
        blockedOutputsMessaging: 'Sorry, the model cannot answer this question.',
        contentFilters: [{ type: 'VIOLENCE', inputStrength: 'HIGH', outputStrength: 'MEDIUM' }],
        deniedTopics: [
          {
            name: 'Investment advice',
            definition: 'Recommendations about investing money.',
            examples: ['Which stock should I buy?'],
          },
        ],
        words: [],
        profanityFilter: true,
        piiEntities: [{ type: 'EMAIL', action: 'ANONYMIZE' }],
        regexes: [],
      },
    ]);
  });
});
