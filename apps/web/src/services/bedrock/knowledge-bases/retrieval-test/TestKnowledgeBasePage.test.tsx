import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  mockApi,
  type MockApiResponse,
  renderApp,
} from '../../../../test/test-utils';
import {
  KB_API,
  KB_DETAIL_API,
  KB_ID,
  knowledgeBase,
  knowledgeBaseSummary,
} from '../knowledge-bases-test-data';
import { MODEL_OPTIONS, NOVA_LITE } from '../vector/vector-test-data';

const TEST_PATH = `/bedrock/knowledge-bases/${KB_ID}/test`;
const RETRIEVE_API = `${KB_DETAIL_API}/retrieve`;
const GENERATE_API = `${KB_DETAIL_API}/retrieve-and-generate`;
const TEXT = 'Employees get 25 days of leave.';
const NOTICE = 'No language model runs in this emulator.';
const CHUNK = {
  text: TEXT,
  source: 's3://lc-docs/leave.txt',
  score: 0.47434,
  metadata: { team: 'hr' },
};
const INPUT = 'Enter your message here';

function routes(extra: Record<string, MockApiResponse> = {}): Record<string, MockApiResponse> {
  return {
    [`GET ${KB_DETAIL_API}`]: { body: { knowledgeBase: knowledgeBase({ type: 'VECTOR' }) } },
    '/api/bedrock/model-options': { body: MODEL_OPTIONS },
    [`POST ${RETRIEVE_API}`]: { body: { chunks: [CHUNK] } },
    [`POST ${GENERATE_API}`]: {
      body: {
        response: {
          sessionId: 'session-1',
          text: `${NOTICE} ${TEXT}`,
          citations: [{ text: TEXT, sources: [{ ...CHUNK, score: null }] }],
        },
      },
    },
    ...extra,
  };
}

async function ask(user: UserEvent, question: string): Promise<void> {
  await user.type(await screen.findByRole('textbox', { name: INPUT }), question);
  await user.click(screen.getByRole('button', { name: 'Run' }));
}

async function chooseModel(user: UserEvent): Promise<void> {
  await user.click(await screen.findByRole('checkbox', { name: /Generate responses/ }));
  await user.click(screen.getByRole('button', { name: 'Select model' }));
  const dialog = await screen.findByRole('dialog', { name: 'Select model' });
  await user.click(await within(dialog).findByRole('option', { name: /Nova Lite/ }));
  await user.click(within(dialog).getByRole('button', { name: 'Apply' }));
}

describe('TestKnowledgeBasePage', () => {
  it('should show the source chunks of a question with their score and metadata', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(routes());
    renderApp(TEST_PATH);

    // Act
    await ask(user, 'How many days of leave?');
    await user.click(await screen.findByRole('button', { name: 'Show source details' }));
    await user.click(screen.getByRole('button', { name: 'Source chunk 1' }));

    // Assert
    expect(getRequestBodies(fetchMock, 'POST', RETRIEVE_API)).toEqual([
      { query: 'How many days of leave?', settings: {} },
    ]);
    expect(screen.getAllByText(TEXT).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: CHUNK.source })[0]).toHaveAttribute(
      'href',
      '/s3/buckets/lc-docs/object?prefix=leave.txt',
    );
    expect(screen.getByText('0.4743')).toBeInTheDocument();
    expect(screen.getByText('hr')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: INPUT })).toHaveValue('');
  });

  it('should cite the sources of a response and go on with its session', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(routes());
    renderApp(TEST_PATH);
    await chooseModel(user);

    // Act
    await ask(user, 'leave?');
    await screen.findByRole('button', { name: '[1]' });
    await ask(user, 'and travel?');
    await waitFor(() => expect(screen.getAllByRole('button', { name: '[1]' })).toHaveLength(2));
    await user.click(screen.getAllByRole('button', { name: '[1]' })[0] as HTMLElement);

    // Assert
    expect(await screen.findByText('Source 1')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', GENERATE_API)).toEqual([
      { query: 'leave?', settings: {}, modelArn: NOVA_LITE.modelArn },
      {
        query: 'and travel?',
        settings: {},
        modelArn: NOVA_LITE.modelArn,
        sessionId: 'session-1',
      },
    ]);
  });

  it('should clear the chat but keep the typed question when responses are turned on', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(routes());
    renderApp(TEST_PATH);
    await ask(user, 'leave?');
    await screen.findByText(TEXT);
    await user.type(screen.getByRole('textbox', { name: INPUT }), 'next question');

    // Act
    await user.click(screen.getByRole('checkbox', { name: /Generate responses/ }));

    // Assert
    expect(screen.queryByText(TEXT)).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: INPUT })).toHaveValue('next question');
  });

  it('should not ask before a model is chosen', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(routes());
    renderApp(TEST_PATH);
    await user.click(await screen.findByRole('checkbox', { name: /Generate responses/ }));

    // Act
    await ask(user, 'leave?');

    // Assert
    const reasons = await screen.findAllByText('Select a model to generate responses.');
    expect(reasons.length).toBeGreaterThan(0);
    expect(getRequestBodies(fetchMock, 'POST', GENERATE_API)).toHaveLength(0);
    expect(getRequestBodies(fetchMock, 'POST', RETRIEVE_API)).toHaveLength(0);
  });

  it('should send the configurations and leave the search type out for a managed one', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      routes({ [`GET ${KB_DETAIL_API}`]: { body: { knowledgeBase: knowledgeBase() } } }),
    );
    renderApp(TEST_PATH);
    await user.click(await screen.findByRole('button', { name: 'Configurations' }));
    const dialog = await screen.findByRole('dialog', { name: 'Configurations' });

    // Act
    await user.type(within(dialog).getByRole('spinbutton'), '3');
    const hasSearchType = within(dialog).queryByText('Search Type') !== null;
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    await ask(user, 'leave?');

    // Assert
    await screen.findByText(TEXT);
    expect(hasSearchType).toBe(false);
    expect(getRequestBodies(fetchMock, 'POST', RETRIEVE_API)).toEqual([
      { query: 'leave?', settings: { numberOfResults: 3 } },
    ]);
  });

  it('should keep the question when the query fails', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'The vector index does not exist.';
    mockApi(
      routes({
        [`POST ${RETRIEVE_API}`]: { status: 424, body: errorBody('DependencyFailed', message) },
      }),
    );
    renderApp(TEST_PATH);

    // Act
    await ask(user, 'leave?');

    // Assert
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: INPUT })).toHaveValue('leave?');
  });

  it('should open from the list for one selected Knowledge Base', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(routes({ [KB_API]: { body: { knowledgeBases: [knowledgeBaseSummary()] } } }));
    renderApp('/bedrock/knowledge-bases');
    await user.click(await screen.findByRole('checkbox', { name: 'Select lc-kb' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Test' }));

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Test Knowledge Base' }),
    ).toBeInTheDocument();
  });
});
