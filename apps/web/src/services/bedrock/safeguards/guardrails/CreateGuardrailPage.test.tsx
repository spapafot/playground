import { fireEvent, screen, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  GUARDRAIL_API,
  GUARDRAILS_API,
  POLICIES_API,
  POLICY_API,
  POLICY_ARN,
  guardrail,
  policySummary,
  policyVersion,
} from '../safeguards-test-data';

const CREATE_PATH = '/bedrock/guardrails/create';

function mockWizardApi(routes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [`POST ${GUARDRAILS_API}`]: {
      status: 201,
      body: { guardrail: guardrail({ name: 'lc-guardrail' }) },
    },
    [GUARDRAIL_API]: { body: { guardrail: guardrail() } },
    [`${GUARDRAIL_API}/versions`]: { body: { versions: [] } },
    [`${GUARDRAIL_API}/tags`]: { body: { tags: {} } },
    [POLICIES_API]: { body: { policies: [policySummary()] } },
    [`${POLICY_API}/versions`]: { body: { versions: [policyVersion('1')] } },
    ...routes,
  });
}

async function typeName(user: UserEvent, name: string): Promise<void> {
  await user.type(await screen.findByPlaceholderText('Enter name'), name);
}

/** Next, then wait for the step's heading (optional steps add "- optional" to it). */
async function nextTo(user: UserEvent, title: string): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await screen.findByRole('heading', { level: 1, name: new RegExp(`^${title}`) });
}

/** The create wizard has no "Skip to" (as in the console): Next through the optional steps. */
async function nextToReview(user: UserEvent): Promise<void> {
  for (let step = 1; step < 8; step += 1) {
    await user.click(screen.getByRole('button', { name: 'Next' }));
  }
  await screen.findByRole('heading', { level: 1, name: 'Review and create' });
}

describe('CreateGuardrailPage', () => {
  it('should open step 1 with the console defaults, every step listed and no skip', async () => {
    // Arrange
    mockWizardApi();

    // Act
    renderApp(CREATE_PATH);

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Provide guardrail details' }),
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText(
        'Example - Sorry, please ask questions related to credit card inquiries.',
      ),
    ).toHaveValue('Sorry, the model cannot answer this question.');
    expect(
      screen.getByRole('checkbox', { name: 'Apply the same blocked message for responses' }),
    ).toBeChecked();
    expect(screen.queryByRole('button', { name: /Skip to/ })).not.toBeInTheDocument();
    for (const title of [
      'Configure content filters',
      'Add denied topics',
      'Add word filters',
      'Add sensitive information filters',
      'Add contextual grounding check',
      'Add Automated Reasoning check',
      'Review and create',
    ]) {
      expect(screen.getAllByText(title).length).toBeGreaterThan(0);
    }
  });

  it('should keep step 1 open while the name is invalid', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockWizardApi();
    renderApp(CREATE_PATH);
    await typeName(user, 'bad name');

    // Act
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Assert
    expect(
      await screen.findByText('Valid characters are a-z, A-Z, 0-9, _ (underscore) and - (hyphen).'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Provide guardrail details' }),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', GUARDRAILS_API)).toHaveLength(0);
  });

  it('should keep the closed tags open while a missing key is typed', async () => {
    const user = userEvent.setup();
    mockWizardApi();
    renderApp(CREATE_PATH);
    await typeName(user, 'lc-guardrail');
    const section = screen.getByRole('button', { name: 'Tags - optional' });
    await user.click(section);
    await user.click(screen.getByRole('button', { name: 'Add new tag' }));
    await user.type(screen.getByRole('textbox', { name: /Value/ }), 'lc');
    await user.click(section);
    expect(section).toHaveAttribute('aria-expanded', 'false');

    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(section).toHaveAttribute('aria-expanded', 'true');

    await user.type(screen.getByRole('textbox', { name: /^Key/ }), 'team');
    expect(section).toHaveAttribute('aria-expanded', 'true');
  });

  it('should create a guardrail from the details step alone and open it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockWizardApi();
    renderApp(CREATE_PATH);
    await typeName(user, 'lc-guardrail');
    await user.click(
      screen.getByRole('checkbox', { name: 'Apply the same blocked message for responses' }),
    );
    const responseMessage = await screen.findByRole('textbox', {
      name: /Messaging for blocked responses/,
    });
    await user.clear(responseMessage);
    await user.type(responseMessage, 'No answer.');
    await user.click(screen.getByRole('button', { name: 'Tags - optional' }));
    await user.click(screen.getByRole('button', { name: 'Add new tag' }));
    await user.type(screen.getByRole('textbox', { name: 'Key' }), 'team');
    await user.type(screen.getByRole('textbox', { name: /Value/ }), 'lc');

    // Act
    await nextToReview(user);
    await user.click(screen.getByRole('button', { name: 'Create guardrail' }));

    // Assert
    expect(await screen.findByText('Guardrail lc-guardrail created.')).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Guardrail overview' }),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', GUARDRAILS_API)).toEqual([
      {
        name: 'lc-guardrail',
        blockedInputMessaging: 'Sorry, the model cannot answer this question.',
        blockedOutputsMessaging: 'No answer.',
        contentFilters: [],
        deniedTopics: [],
        words: [],
        profanityFilter: false,
        piiEntities: [],
        regexes: [],
        tiers: {
          guardrailProfileId: null,
          contentFilters: 'CLASSIC',
          deniedTopics: 'CLASSIC',
          contextualGrounding: 'CLASSIC',
        },
        tags: { team: 'lc' },
      },
    ]);
  });

  it('should open the review step and create nothing for a double click on Next', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockWizardApi();
    renderApp(CREATE_PATH);
    await typeName(user, 'lc-guardrail');
    for (let step = 1; step < 7; step += 1) {
      await user.click(screen.getByRole('button', { name: 'Next' }));
    }
    await screen.findByRole('heading', { level: 1, name: /Automated Reasoning/ });

    // Act: the second click lands on the button that took the place of "Next"
    fireEvent.click(screen.getByRole('button', { name: 'Next' }), { detail: 1 });
    fireEvent.click(screen.getByRole('button', { name: 'Create guardrail' }), { detail: 2 });
    await user.click(await screen.findByRole('button', { name: 'Create guardrail' }));

    // Assert
    expect(await screen.findByText('Guardrail lc-guardrail created.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', GUARDRAILS_API)).toHaveLength(1);
  });

  it('should send the filters, topics, words, PII types and checks of every step', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockWizardApi();
    renderApp(CREATE_PATH);
    await typeName(user, 'lc-guardrail');
    await nextTo(user, 'Configure content filters');
    await user.click(
      screen.getByRole('checkbox', { name: 'Configure harmful categories filters' }),
    );
    await user.click(screen.getByRole('button', { name: /Hate responses/ }));
    await user.click(await screen.findByRole('option', { name: 'Low' }));
    await user.click(screen.getByRole('checkbox', { name: 'Configure prompt attacks filter' }));

    await nextTo(user, 'Add denied topics');
    await user.click(screen.getByRole('button', { name: 'Add denied topic' }));
    const topicDialog = await screen.findByRole('dialog', { name: 'Add denied topic' });
    await user.type(
      within(topicDialog).getByRole('textbox', { name: 'Name' }),
      'Investment advice',
    );
    await user.type(
      within(topicDialog).getByRole('textbox', { name: /Definition/ }),
      'Stocks and bonds.',
    );
    await user.type(
      within(topicDialog).getByRole('textbox', { name: /Sample phrases/ }),
      'Which stock?',
    );
    await user.click(within(topicDialog).getByRole('button', { name: 'Add' }));
    expect(await screen.findByRole('cell', { name: 'Stocks and bonds.' })).toBeInTheDocument();

    await nextTo(user, 'Add word filters');
    await user.click(screen.getByRole('checkbox', { name: /Filter profanity/ }));
    await user.click(screen.getByRole('button', { name: 'Add word or phrase' }));
    await user.type(screen.getByRole('textbox', { name: 'Word or phrase 1' }), 'zanzibar');

    await nextTo(user, 'Add sensitive information filters');
    await user.click(screen.getByRole('button', { name: 'Add new PII' }));
    await user.click(screen.getByRole('button', { name: /^PII type/ }));
    await user.click(await screen.findByRole('option', { name: 'Email' }));

    await nextTo(user, 'Add contextual grounding check');
    await user.click(screen.getByRole('checkbox', { name: 'Enable relevance check' }));

    await nextTo(user, 'Add Automated Reasoning check');
    await user.click(screen.getByRole('checkbox', { name: 'Enable Automated Reasoning policy' }));
    // The selects are named by their column label, then their own label
    await user.click(screen.getByRole('button', { name: /^Policy Policy 1/ }));
    await user.click(await screen.findByRole('option', { name: /lc-policy/ }));
    await user.click(screen.getByRole('button', { name: /^Policy version/ }));
    await user.click(await screen.findByRole('option', { name: 'Version 1' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByRole('heading', { level: 1, name: 'Review and create' });
    await user.click(screen.getByRole('button', { name: 'Create guardrail' }));

    // Assert
    await screen.findByText('Guardrail lc-guardrail created.');
    expect(getRequestBodies(fetchMock, 'POST', GUARDRAILS_API)).toEqual([
      expect.objectContaining({
        contentFilters: [
          { type: 'HATE', inputStrength: 'HIGH', outputStrength: 'LOW' },
          { type: 'INSULTS', inputStrength: 'HIGH', outputStrength: 'HIGH' },
          { type: 'SEXUAL', inputStrength: 'HIGH', outputStrength: 'HIGH' },
          { type: 'VIOLENCE', inputStrength: 'HIGH', outputStrength: 'HIGH' },
          { type: 'MISCONDUCT', inputStrength: 'HIGH', outputStrength: 'HIGH' },
          { type: 'PROMPT_ATTACK', inputStrength: 'HIGH', outputStrength: 'NONE' },
        ],
        deniedTopics: [
          {
            name: 'Investment advice',
            definition: 'Stocks and bonds.',
            examples: ['Which stock?'],
          },
        ],
        words: ['zanzibar'],
        profanityFilter: true,
        piiEntities: [{ type: 'EMAIL', action: 'BLOCK' }],
        contextualGrounding: { relevanceThreshold: 0.7 },
        automatedReasoning: { policyArns: [`${POLICY_ARN}:1`] },
      }),
    ]);
  });

  it('should send the Standard tier, the guardrail profile and the KMS key', async () => {
    // Arrange
    const user = userEvent.setup();
    const kmsKeyArn = 'arn:aws:kms:us-east-1:000000000000:key/00000000-0000-0000-0000-000000000000';
    const fetchMock = mockWizardApi({ 'GET /api/kms/keys': { body: { keys: [] } } });
    renderApp(CREATE_PATH);
    await typeName(user, 'lc-guardrail');
    await user.click(screen.getByRole('button', { name: /^KMS key selection/ }));
    await user.click(
      screen.getByRole('checkbox', { name: 'Customize encryption settings (advanced)' }),
    );
    await user.type(screen.getByRole('combobox', { name: 'Choose an AWS KMS key' }), kmsKeyArn);
    await nextTo(user, 'Configure content filters');
    await user.click(screen.getByRole('checkbox', { name: 'Configure prompt attacks filter' }));
    await user.click(screen.getByRole('radio', { name: /^Standard/ }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    const error = await screen.findByText(/^The Standard tier requires Cross-Region inference/);

    // Act
    await user.click(screen.getByRole('button', { name: 'Previous' }));
    await user.click(await screen.findByRole('button', { name: /^Cross-Region inference/ }));
    await user.click(screen.getByRole('checkbox', { name: /^Enable Cross-Region inference/ }));
    await nextTo(user, 'Configure content filters');
    await nextTo(user, 'Add denied topics');
    for (let step = 3; step < 8; step += 1) {
      await user.click(screen.getByRole('button', { name: 'Next' }));
    }
    await screen.findByRole('heading', { level: 1, name: 'Review and create' });
    const shown = ['us.guardrail.v1:0', kmsKeyArn, 'Standard'].map((text) =>
      screen.getByText(text),
    );
    await user.click(screen.getByRole('button', { name: 'Create guardrail' }));

    // Assert
    expect(error).not.toBeInTheDocument();
    expect(shown).toHaveLength(3);
    await screen.findByText('Guardrail lc-guardrail created.');
    expect(getRequestBodies(fetchMock, 'POST', GUARDRAILS_API)).toEqual([
      expect.objectContaining({
        kmsKeyArn,
        tiers: {
          guardrailProfileId: 'us.guardrail.v1:0',
          contentFilters: 'STANDARD',
          deniedTopics: 'CLASSIC',
          contextualGrounding: 'CLASSIC',
        },
      }),
    ]);
  });

  it('should send the user back to a step whose fields are incomplete', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockWizardApi();
    renderApp(CREATE_PATH);
    await typeName(user, 'lc-guardrail');
    await nextTo(user, 'Configure content filters');
    await nextTo(user, 'Add denied topics');
    await nextTo(user, 'Add word filters');
    await user.click(screen.getByRole('button', { name: 'Add word or phrase' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Assert
    expect(await screen.findByText('Enter a word or phrase.')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: /^Add word filters/ }),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', GUARDRAILS_API)).toHaveLength(0);
  });

  it('should report a duplicate name and stay on the review step', async () => {
    // Arrange
    const user = userEvent.setup();
    mockWizardApi({
      [`POST ${GUARDRAILS_API}`]: {
        status: 409,
        body: errorBody('ConflictException', 'a guardrail named lc-guardrail already exists'),
      },
    });
    renderApp(CREATE_PATH);
    await typeName(user, 'lc-guardrail');
    await nextToReview(user);

    // Act
    await user.click(screen.getByRole('button', { name: 'Create guardrail' }));

    // Assert
    expect(
      await screen.findByText('a guardrail named lc-guardrail already exists'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Review and create' }),
    ).toBeInTheDocument();
  });
});
