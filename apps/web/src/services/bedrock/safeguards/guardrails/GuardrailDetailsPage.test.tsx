import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  renderApp,
} from '../../../../test/test-utils';
import {
  changedTwiceElsewhere,
  doubleClickAroundAnswer,
} from '../../components/bedrock-component-test-utils';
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

/** A guardrail whose filters are partly off or only detect, as another tool can store it. */
const LIMITED_GUARDRAIL = guardrail({
  piiEntities: [{ type: 'EMAIL', action: 'BLOCK' }],
  regexes: [{ name: 'order', pattern: 'ORD', action: 'BLOCK', description: null }],
  contextualGrounding: { groundingThreshold: 0.7, relevanceThreshold: 0.6 },
  limitedChecks: [
    { list: 'contentFilters', entry: 'VIOLENCE', prompts: 'OFF', responses: 'OFF' },
    { list: 'deniedTopics', entry: 'Investment advice', prompts: 'NONE', responses: null },
    { list: 'words', entry: 'flibbertigibbet', prompts: 'NONE', responses: 'NONE' },
    { list: 'profanityFilter', entry: 'PROFANITY', prompts: null, responses: 'OFF' },
    { list: 'piiEntities', entry: 'EMAIL', prompts: 'ANONYMIZE', responses: null },
    { list: 'regexes', entry: 'order', prompts: 'OFF', responses: 'NONE' },
    { list: 'contextualGrounding', entry: 'GROUNDING', prompts: null, responses: 'NONE' },
  ],
});

describe('GuardrailDetailsPage', () => {
  it('should say which filters are off or only detect', async () => {
    // Arrange
    mockDetailsApi({ [`GET ${GUARDRAIL_API}`]: { body: { guardrail: LIMITED_GUARDRAIL } } });

    // Act
    renderApp(DETAILS_PATH);

    // Assert
    expect(
      await screen.findByRole('cell', { name: 'Violence Prompts and responses: off' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('rowheader', { name: 'Investment advice Prompts: detect only' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('flibbertigibbet (Prompts and responses: detect only)'),
    ).toBeInTheDocument();
    expect(screen.getByText('Responses: off')).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Email Prompts: mask' })).toBeInTheDocument();
    expect(
      screen.getByRole('rowheader', { name: 'order Prompts: off. Responses: detect only' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Responses: detect only')).toBeInTheDocument();
  });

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

  it('should show a refused version in its dialog', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'The guardrail is being updated.';
    mockDetailsApi({
      [`POST ${VERSIONS_API}`]: { status: 409, body: errorBody('ConflictException', message) },
    });
    renderApp(DETAILS_PATH);
    await user.click(await screen.findByRole('button', { name: 'Create version' }));
    const dialog = await screen.findByRole('dialog', { name: 'Create version' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Create version' }));

    // Assert
    await expectErrorInDialog('Create version', { header: 'Failed to create version', message });
  });

  it('should show the AWS tags apart and a refused tag save in its dialog', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'The tags changed since you opened this page.';
    const tags = { team: 'lc', 'aws:cloudformation:stack-name': 'lc-stack' };
    const fetchMock = mockDetailsApi({
      [`GET ${GUARDRAIL_API}/tags`]: { body: { tags } },
      [`PUT ${GUARDRAIL_API}/tags`]: { status: 409, body: errorBody('ConflictException', message) },
    });
    renderApp(DETAILS_PATH);
    await user.click(await screen.findByRole('button', { name: 'Manage tags' }));
    const dialog = await screen.findByRole('dialog', { name: 'Manage tags' });
    const reservedKey = within(dialog).getByText('aws:cloudformation:stack-name');

    // Act
    await user.click(within(dialog).getByRole('button', { name: /^Remove/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(reservedKey).toBeVisible();
    await expectErrorInDialog('Manage tags', { header: 'Failed to update tags', message });
    expect(getRequestBodies(fetchMock, 'PUT', `${GUARDRAIL_API}/tags`)).toEqual([
      { tags: {}, loaded: tags },
    ]);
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
  async function removeWordAndSave(user: ReturnType<typeof userEvent.setup>): Promise<void> {
    await user.click(await screen.findByRole('button', { name: 'Remove' }));
    await user.click(screen.getByRole('button', { name: 'Skip to Review and save' }));
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));
  }

  it('should open the asked step with the draft values and save only what changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailsApi({
      [`PATCH ${GUARDRAIL_API}`]: { body: { guardrail: guardrail() } },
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
    await removeWordAndSave(user);

    // Assert
    expect(await screen.findByText('Guardrail lc-guardrail updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', GUARDRAIL_API)).toEqual([
      { words: [], loaded: { words: ['flibbertigibbet'] } },
    ]);
  });

  it('should say in every step which filters are off or only detect', async () => {
    // Arrange
    const user = userEvent.setup();
    mockDetailsApi({ [`GET ${GUARDRAIL_API}`]: { body: { guardrail: LIMITED_GUARDRAIL } } });
    const next = async () => user.click(screen.getByRole('button', { name: 'Next' }));

    // Act and assert
    renderApp(`${DETAILS_PATH}/edit?step=1`);
    expect(await screen.findByText('Prompts and responses: off')).toBeInTheDocument();
    await next();
    expect(await screen.findByText('Prompts: detect only')).toBeInTheDocument();
    await next();
    expect(await screen.findByText('Responses: off')).toBeInTheDocument();
    expect(screen.getByText('Prompts and responses: detect only')).toBeInTheDocument();
    await next();
    expect(await screen.findByText('Prompts: mask')).toBeInTheDocument();
    expect(screen.getByText('Prompts: off. Responses: detect only')).toBeInTheDocument();
    await next();
    expect(await screen.findByText(/Responses: detect only$/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Skip to Review and save' }));
    expect(
      await screen.findByRole('cell', { name: 'Violence Prompts and responses: off' }),
    ).toBeInTheDocument();
  });

  it('should send nothing when nothing changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailsApi();
    renderApp(`${DETAILS_PATH}/edit?step=3`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Skip to Review and save' }));
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByRole('heading', { name: 'Guardrail overview' })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', GUARDRAIL_API)).toEqual([]);
  });

  it('should show the stored words after a change made elsewhere and save over them', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailsApi({
      ...changedElsewhere({
        read: `GET ${GUARDRAIL_API}`,
        save: `PATCH ${GUARDRAIL_API}`,
        before: { guardrail: guardrail() },
        after: { guardrail: guardrail({ words: ['flibbertigibbet', 'gobbledygook'] }) },
        saved: { status: 200, body: { guardrail: guardrail({ words: [] }) } },
      }),
    });
    renderApp(`${DETAILS_PATH}/edit?step=3`);
    await removeWordAndSave(user);
    const stored = await screen.findByText(
      'Custom words and phrases: flibbertigibbet; gobbledygook',
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(stored).toBeInTheDocument();
    expect(await screen.findByText('Guardrail lc-guardrail updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', GUARDRAIL_API)[1]).toEqual({
      words: [],
      loaded: { words: ['flibbertigibbet', 'gobbledygook'] },
    });
  });

  it('should not save over a second change elsewhere with the end of a double click', async () => {
    // Arrange
    const user = userEvent.setup();
    const theirs = (word: string) => ({
      guardrail: guardrail({ words: ['flibbertigibbet', word] }),
    });
    const fetchMock = mockDetailsApi({
      ...changedTwiceElsewhere({
        read: `GET ${GUARDRAIL_API}`,
        save: `PATCH ${GUARDRAIL_API}`,
        states: [{ guardrail: guardrail() }, theirs('gobbledygook'), theirs('zanzibar')],
        saved: { body: { guardrail: guardrail({ words: [] }) } },
      }),
    });
    renderApp(`${DETAILS_PATH}/edit?step=3`);
    await removeWordAndSave(user);
    await screen.findByText(/flibbertigibbet; gobbledygook/);

    // Act
    await doubleClickAroundAnswer('Save changes', 'flibbertigibbet; zanzibar');

    // Assert
    expect(getRequestBodies(fetchMock, 'PATCH', GUARDRAIL_API)).toHaveLength(2);
    expect(screen.getByText(/flibbertigibbet; zanzibar/)).toBeInTheDocument();
  });

  it('should name the tiers that changed elsewhere and save those of the form', async () => {
    // Arrange
    const user = userEvent.setup();
    const { tiers } = guardrail();
    const elsewhere = { ...tiers, guardrailProfileId: 'us.guardrail.v1:0' };
    const fetchMock = mockDetailsApi({
      ...changedElsewhere({
        read: `GET ${GUARDRAIL_API}`,
        save: `PATCH ${GUARDRAIL_API}`,
        before: { guardrail: guardrail() },
        after: { guardrail: guardrail({ tiers: elsewhere }) },
        saved: { status: 200, body: { guardrail: guardrail() } },
      }),
    });
    renderApp(`${DETAILS_PATH}/edit?step=2`);
    await user.click(await screen.findByRole('radio', { name: 'Select Investment advice' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(screen.getByRole('button', { name: 'Skip to Review and save' }));
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));
    const stored = await screen.findByText(
      /^Safeguard tiers and guardrail profile: Guardrail profile us.guardrail.v1:0; Content filters tier Classic/,
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(stored).toBeInTheDocument();
    expect(await screen.findByText('Guardrail lc-guardrail updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', GUARDRAIL_API)[1]).toEqual({
      deniedTopics: [],
      tiers,
      loaded: { deniedTopics: guardrail().deniedTopics, tiers: elsewhere },
    });
  });

  it('should show a refused save on the review step', async () => {
    // Arrange
    const user = userEvent.setup();
    mockDetailsApi({
      [`PATCH ${GUARDRAIL_API}`]: {
        status: 400,
        body: errorBody('ValidationException', 'The guardrail is being updated.'),
      },
    });
    renderApp(`${DETAILS_PATH}/edit?step=3`);

    // Act
    await removeWordAndSave(user);

    // Assert
    expect(await screen.findByText('The guardrail is being updated.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Review and save' })).toBeVisible();
  });

  it('should keep a stored definition that is longer than the form takes', async () => {
    // Arrange
    const user = userEvent.setup();
    const topic = { name: 'Investment advice', definition: 'a'.repeat(300), examples: [] };
    const { tiers } = guardrail();
    const fetchMock = mockDetailsApi({
      [`GET ${GUARDRAIL_API}`]: { body: { guardrail: guardrail({ deniedTopics: [topic] }) } },
      [`PATCH ${GUARDRAIL_API}`]: { body: { guardrail: guardrail() } },
    });
    renderApp(`${DETAILS_PATH}/edit?step=2`);
    await user.click(await screen.findByRole('radio', { name: 'Select Investment advice' }));
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');
    const name = within(dialog).getByRole('textbox', { name: /Name/ });

    // Act
    await user.clear(name);
    await user.type(name, 'Investing');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await user.click(screen.getByRole('button', { name: 'Skip to Review and save' }));
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Guardrail lc-guardrail updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', GUARDRAIL_API)).toEqual([
      {
        deniedTopics: [{ ...topic, name: 'Investing', storedName: 'Investment advice' }],
        tiers,
        loaded: { deniedTopics: [topic], tiers },
      },
    ]);
  });
});
