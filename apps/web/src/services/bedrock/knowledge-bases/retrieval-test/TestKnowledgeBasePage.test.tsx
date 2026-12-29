import { fireEvent, screen, waitFor, within } from '@testing-library/react';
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
  OPEN_SEARCH_STORE,
} from '../knowledge-bases-test-data';
import { MODEL_OPTIONS, NOVA_LITE } from '../vector/vector-test-data';

const TEST_PATH = `/bedrock/knowledge-bases/${KB_ID}/test`;
const RETRIEVE_API = `${KB_DETAIL_API}/retrieve`;
const GENERATE_API = `${KB_DETAIL_API}/retrieve-and-generate`;
const AGENTIC_API = `${KB_API}/agentic-retrieve`;
const OTHER_KB_ID = 'KB87654321';
const TEXT = 'Employees get 25 days of leave.';
const NOTICE = 'No language model runs in this emulator.';
const CHUNK = {
  text: TEXT,
  source: 's3://lc-docs/leave.txt',
  score: 0.47434,
  metadata: { team: 'hr' },
};
const INPUT = 'Write a prompt';
const TITLE = 'Test Knowledge Base (KB): lc-kb';
const DEFAULT_SETTINGS = { numberOfResults: 5 };
const DEFAULT_STEP = { maxTokens: 512, stopSequences: [], temperature: 0, topP: 0.9 };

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

async function chooseRetrievalOnly(user: UserEvent): Promise<void> {
  await user.click(await screen.findByRole('radio', { name: /^Standard retrieval only/ }));
}

async function chooseModel(user: UserEvent): Promise<void> {
  await user.click(await screen.findByRole('button', { name: 'Select model' }));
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
    await chooseRetrievalOnly(user);

    // Act
    await ask(user, 'How many days of leave?');
    await user.click(await screen.findByRole('button', { name: 'Details' }));
    await user.click(screen.getByRole('button', { name: 'Metadata associated with this chunk' }));

    // Assert
    expect(getRequestBodies(fetchMock, 'POST', RETRIEVE_API)).toEqual([
      { query: 'How many days of leave?', settings: DEFAULT_SETTINGS },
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
    const request = {
      settings: DEFAULT_SETTINGS,
      modelArn: NOVA_LITE.modelArn,
      generation: DEFAULT_STEP,
      orchestration: DEFAULT_STEP,
    };
    expect(await screen.findByText('Source 1')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', GENERATE_API)).toEqual([
      { query: 'leave?', ...request },
      { query: 'and travel?', ...request, sessionId: 'session-1' },
    ]);
  });

  it('should keep the chat and its session when another API is chosen', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(routes());
    renderApp(TEST_PATH);
    await chooseModel(user);
    await ask(user, 'leave?');
    await screen.findByRole('button', { name: '[1]' });

    // Act
    await chooseRetrievalOnly(user);
    await ask(user, 'only the chunks?');
    await waitFor(() => expect(screen.getAllByRole('group', { name: 'Answer' })).toHaveLength(2));
    await user.click(screen.getByRole('radio', { name: /^Standard retrieval with answer/ }));
    await ask(user, 'and travel?');

    // Assert
    await waitFor(() => expect(screen.getAllByRole('group', { name: 'Answer' })).toHaveLength(3));
    expect(getRequestBodies(fetchMock, 'POST', GENERATE_API)).toEqual([
      expect.not.objectContaining({ sessionId: expect.anything() }),
      expect.objectContaining({ query: 'and travel?', sessionId: 'session-1' }),
    ]);
  });

  it('should clear the chat but keep the typed question when another model is chosen', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(routes());
    renderApp(TEST_PATH);
    await chooseModel(user);
    await ask(user, 'leave?');
    await screen.findByRole('button', { name: '[1]' });
    await user.type(screen.getByRole('textbox', { name: INPUT }), 'next question');

    // Act
    await user.click(screen.getByRole('button', { name: 'Change' }));
    const dialog = await screen.findByRole('dialog', { name: 'Select model' });
    await user.click(await within(dialog).findByRole('option', { name: /Nova Lite/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Apply' }));

    // Assert
    expect(screen.queryByRole('group', { name: 'Answer' })).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: INPUT })).toHaveValue('next question');
  });

  it('should cut a long passage in the chat and show all of it in the details', async () => {
    // Arrange
    const user = userEvent.setup();
    const text = 'x'.repeat(250);
    mockApi(routes({ [`POST ${RETRIEVE_API}`]: { body: { chunks: [{ ...CHUNK, text }] } } }));
    renderApp(TEST_PATH);
    await chooseRetrievalOnly(user);

    // Act
    await ask(user, 'leave?');
    const answer = await screen.findByRole('group', { name: 'Answer' });
    const isWholeInChat = within(answer).queryByText(text) !== null;
    await user.click(within(answer).getByRole('button', { name: 'Details' }));

    // Assert
    expect(isWholeInChat).toBe(false);
    expect(within(answer).getByText(`${'x'.repeat(200)}...`)).toBeVisible();
    expect(screen.getByText(text)).toBeVisible();
  });

  it('should take a question only after a model is chosen', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(routes());
    renderApp(TEST_PATH);

    // Act
    const input = await screen.findByRole('textbox', { name: INPUT });
    const isDisabledAtFirst = input.hasAttribute('disabled');
    await chooseModel(user);

    // Assert
    expect(isDisabledAtFirst).toBe(true);
    expect(input).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Run' })).toBeDisabled();
  });

  it('should send the prompts and the inference parameters that were changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(routes());
    renderApp(TEST_PATH);
    await chooseModel(user);
    const [maxTokens] = screen.getAllByRole('spinbutton', { name: 'Maximum output tokens' });
    const [stopSequence] = screen.getAllByRole('textbox', { name: 'Stop sequence' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Edit generation prompt' }));
    await user.type(screen.getByRole('textbox', { name: 'Generation prompt' }), 'Be short.');
    fireEvent.change(maxTokens as HTMLElement, { target: { value: '64' } });
    await user.type(stopSequence as HTMLElement, 'END{Enter}');
    await ask(user, 'leave?');
    await screen.findByRole('button', { name: '[1]' });

    // Assert
    expect(getRequestBodies(fetchMock, 'POST', GENERATE_API)).toEqual([
      expect.objectContaining({
        generation: {
          ...DEFAULT_STEP,
          promptTemplate: 'Be short.',
          maxTokens: 64,
          stopSequences: ['END'],
        },
        orchestration: DEFAULT_STEP,
      }),
    ]);
  });

  it('should show what is wrong in the configurations instead of asking', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(routes());
    renderApp(TEST_PATH);
    await chooseModel(user);
    const [temperature] = screen.getAllByRole('spinbutton', { name: 'Temperature' });
    fireEvent.change(temperature as HTMLElement, { target: { value: '2' } });
    await user.click(screen.getByRole('button', { name: 'Collapse all' }));

    // Act
    await ask(user, 'leave?');

    // Assert
    expect(
      await screen.findByText('The configurations have values that are not valid.'),
    ).toBeVisible();
    expect(screen.getAllByText('Enter a number from 0 to 1.')[0]).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', GENERATE_API)).toHaveLength(0);

    // Act
    await user.click(screen.getByRole('button', { name: 'Reset configurations' }));

    // Assert
    expect(temperature).toHaveValue(0);
    expect(screen.getByRole('button', { name: 'Select model' })).toBeVisible();
  });

  it('should filter the documents only while manual filters are on', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      routes({ [`GET ${KB_DETAIL_API}`]: { body: { knowledgeBase: knowledgeBase() } } }),
    );
    renderApp(TEST_PATH);
    await chooseRetrievalOnly(user);
    await user.click(screen.getByRole('button', { name: /^Metadata filters/ }));
    const manualFilters = screen.getByRole('checkbox', { name: /^Manual filters/ });

    // Act
    await user.click(manualFilters);
    await user.type(screen.getByRole('textbox', { name: 'Key' }), 'team');
    await user.click(screen.getByRole('button', { name: /^Operator/ }));
    await user.click(await screen.findByRole('option', { name: 'equals' }));
    await user.type(screen.getByRole('textbox', { name: /^Value/ }), 'hr');
    await ask(user, 'leave?');
    await screen.findByText(TEXT);
    await user.click(manualFilters);
    await ask(user, 'leave?');
    await waitFor(() => expect(screen.getAllByText(TEXT)).toHaveLength(2));

    // Assert
    expect(screen.queryByText('Search Type')).not.toBeInTheDocument();
    const filter = { key: 'team', operator: 'equals', value: 'hr' };
    expect(getRequestBodies(fetchMock, 'POST', RETRIEVE_API)).toEqual([
      { query: 'leave?', settings: { ...DEFAULT_SETTINGS, filter } },
      { query: 'leave?', settings: DEFAULT_SETTINGS },
    ]);
  });

  it('should offer the search types only for a vector store that has both', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      routes({
        [`GET ${KB_DETAIL_API}`]: {
          body: {
            knowledgeBase: knowledgeBase({ type: 'VECTOR', vectorStore: OPEN_SEARCH_STORE }),
          },
        },
      }),
    );
    renderApp(TEST_PATH);
    await chooseRetrievalOnly(user);
    await user.click(screen.getByRole('button', { name: /^Search Type/ }));

    // Act
    await user.click(screen.getByRole('checkbox', { name: /^Override default search/ }));
    await user.click(screen.getByRole('radio', { name: /^Semantic search only/ }));
    await ask(user, 'leave?');
    await screen.findByText(TEXT);

    // Assert
    expect(getRequestBodies(fetchMock, 'POST', RETRIEVE_API)).toEqual([
      { query: 'leave?', settings: { ...DEFAULT_SETTINGS, searchType: 'SEMANTIC' } },
    ]);
  });

  it('should say that S3 Vectors has no hybrid search', async () => {
    // Arrange
    const user = userEvent.setup();
    const vectorStore = { ...OPEN_SEARCH_STORE, type: 'S3_VECTORS' };
    mockApi(
      routes({
        [`GET ${KB_DETAIL_API}`]: {
          body: { knowledgeBase: knowledgeBase({ type: 'VECTOR', vectorStore }) },
        },
      }),
    );
    renderApp(TEST_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: /^Search Type/ }));

    // Assert
    expect(
      screen.getByText('Only semantic search is available for this vector store'),
    ).toBeVisible();
    expect(screen.getByRole('checkbox', { name: /^Override default search/ })).toBeDisabled();
  });

  it('should open and close the details beside the chat', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(routes());
    renderApp(TEST_PATH);
    await chooseRetrievalOnly(user);
    const toggle = screen.getByRole('checkbox', { name: 'Details' });

    // Act
    await user.click(toggle);
    const hint = 'Select a response from the preview window to see the source details.';
    const showsHint = screen.queryByText(hint) !== null;
    await ask(user, 'leave?');
    await user.click(await screen.findByRole('button', { name: 'Details' }));

    // Assert
    expect(showsHint).toBe(true);
    expect(screen.getByRole('button', { name: 'Source chunk 1' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Copy chunk 1' })).toBeVisible();

    // Act
    await user.click(screen.getByRole('button', { name: 'Collapse all source chunks' }));

    // Assert
    expect(screen.getByRole('button', { name: 'Expand all source chunks' })).toBeVisible();

    // Act
    await user.click(screen.getByRole('button', { name: 'Close details' }));

    // Assert
    expect(toggle).not.toBeChecked();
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
    await chooseRetrievalOnly(user);

    // Act
    await ask(user, 'leave?');

    // Assert
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: INPUT })).toHaveValue('leave?');
  });

  describe('agentic retrieval', () => {
    const STEP = {
      step: 'Planning',
      status: 'SUCCEEDED',
      message: 'Planned the search.',
      queries: ['leave'],
    };
    const AGENTIC_CHUNK = { ...CHUNK, score: null, knowledgeBaseId: OTHER_KB_ID };

    function managedRoutes(
      response: { text: string; citations: unknown[] } | null,
    ): Record<string, MockApiResponse> {
      return routes({
        [`GET ${KB_DETAIL_API}`]: { body: { knowledgeBase: knowledgeBase() } },
        [`GET ${KB_API}`]: {
          body: {
            knowledgeBases: [
              knowledgeBaseSummary(),
              knowledgeBaseSummary({ id: OTHER_KB_ID, name: 'lc-other' }),
              knowledgeBaseSummary({ id: 'KBVECTOR01', name: 'lc-vector', type: 'VECTOR' }),
            ],
          },
        },
        [`POST ${AGENTIC_API}`]: {
          body: { answer: { steps: [STEP], chunks: [AGENTIC_CHUNK], response } },
        },
      });
    }

    it('should not be offered for a Knowledge Base with its own vector store', async () => {
      // Arrange
      mockApi(routes());

      // Act
      renderApp(TEST_PATH);

      // Assert
      const options = await screen.findAllByRole('radio', { name: /^Agentic retrieval/ });
      expect(options).toHaveLength(2);
      options.forEach((option) => expect(option).toBeDisabled());
      expect(screen.getByRole('button', { name: 'Add Managed KB' })).toBeDisabled();
      expect(
        screen.getByText(
          'Select Agentic retrieval only API to test multiple Knowledge Bases together.',
        ),
      ).toBeInTheDocument();
    });

    it('should be the default of a managed Knowledge Base, which has no standard generation', async () => {
      // Arrange
      mockApi(managedRoutes(null));

      // Act
      renderApp(TEST_PATH);

      // Assert
      expect(await screen.findByRole('radio', { name: /^Agentic retrieval with/ })).toBeChecked();
      expect(screen.getByRole('radio', { name: /^Standard retrieval with answer/ })).toBeDisabled();
      expect(screen.getByRole('heading', { name: 'Managed model' })).toBeInTheDocument();
      expect(screen.getByText('Enter a number between 1 and 10')).toBeInTheDocument();
    });

    it('should refuse more than 10 source chunks, which only standard retrieval takes', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(managedRoutes(null));
      renderApp(TEST_PATH);
      const chunkCount = await screen.findByRole('spinbutton', {
        name: 'Maximum number of source chunks',
      });
      fireEvent.change(chunkCount, { target: { value: '11' } });

      // Act
      await ask(user, 'leave?');

      // Assert
      expect(
        await screen.findByText('The configurations have values that are not valid.'),
      ).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', AGENTIC_API)).toHaveLength(0);

      // Act
      await chooseRetrievalOnly(user);
      await user.click(screen.getByRole('button', { name: 'Run' }));

      // Assert
      await screen.findByRole('group', { name: 'Answer' });
      expect(getRequestBodies(fetchMock, 'POST', RETRIEVE_API)).toEqual([
        { query: 'leave?', settings: { numberOfResults: 11 } },
      ]);
    });

    it('should send the conversation with each question, without a model too', async () => {
      // Arrange
      const user = userEvent.setup();
      const response = { text: `${NOTICE} ${TEXT}`, citations: [{ text: TEXT, sources: [CHUNK] }] };
      const fetchMock = mockApi(managedRoutes(response));
      renderApp(TEST_PATH);
      // Act
      await ask(user, 'leave?');
      await screen.findByRole('button', { name: '[1]' });
      await ask(user, 'and travel?');
      await waitFor(() => expect(screen.getAllByRole('button', { name: '[1]' })).toHaveLength(2));

      // Assert
      const first = { role: 'user', text: 'leave?' };
      const request = {
        knowledgeBases: [{ id: KB_ID, settings: DEFAULT_SETTINGS }],
        generatesResponse: true,
      };
      expect(getRequestBodies(fetchMock, 'POST', AGENTIC_API)).toEqual([
        { ...request, messages: [first] },
        {
          ...request,
          messages: [
            first,
            { role: 'assistant', text: response.text },
            { role: 'user', text: 'and travel?' },
          ],
        },
      ]);

      // Act
      await user.click(screen.getAllByRole('button', { name: 'View source chunks' })[0]!);

      // Assert
      expect(screen.getByRole('tab', { name: 'Source chunks' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      expect(screen.getByRole('button', { name: 'Source chunk 1' })).toBeVisible();
    });

    it('should search several managed Knowledge Bases, each with its own settings', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(managedRoutes(null));
      renderApp(TEST_PATH);
      await user.click(await screen.findByRole('radio', { name: /^Agentic retrieval only/ }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Add Managed KB' }));
      const dialog = await screen.findByRole('dialog', { name: 'Add Managed KB (1/2)' });
      const used = within(dialog).getByRole('checkbox', { name: 'Select lc-kb' });
      const isUsedLocked = used.hasAttribute('disabled') && (used as HTMLInputElement).checked;
      const hasVectorKb = within(dialog).queryByText('lc-vector') !== null;
      const addButton = within(dialog).getByRole('button', { name: 'Add Managed KB' });
      const isAddDisabledAtFirst = addButton.hasAttribute('disabled');
      await user.click(within(dialog).getByRole('checkbox', { name: 'Select lc-other' }));
      await user.click(addButton);
      const [, chunkCount] = screen.getAllByRole('spinbutton', {
        name: 'Maximum number of source chunks',
      });
      fireEvent.change(chunkCount as HTMLElement, { target: { value: '2' } });
      await ask(user, 'leave?');
      await user.click(await screen.findByRole('button', { name: 'Trace details' }));
      const iteration = screen.getByRole('button', { name: /^Planning/ });
      const isOpenAtFirst = iteration.getAttribute('aria-expanded');
      await user.click(screen.getByRole('button', { name: 'Expand all iterations' }));

      // Assert
      expect(isUsedLocked).toBe(true);
      expect(hasVectorKb).toBe(false);
      expect(isAddDisabledAtFirst).toBe(true);
      expect(getRequestBodies(fetchMock, 'POST', AGENTIC_API)).toEqual([
        {
          messages: [{ role: 'user', text: 'leave?' }],
          knowledgeBases: [
            { id: KB_ID, settings: DEFAULT_SETTINGS },
            { id: OTHER_KB_ID, settings: { numberOfResults: 2 } },
          ],
          generatesResponse: false,
        },
      ]);
      // The tests run without the styles that hide a closed section
      expect(isOpenAtFirst).toBe('false');
      expect(iteration).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByText('Planned the search.')).toBeVisible();
      expect(screen.getByText('Query 1: leave')).toBeVisible();
      expect(screen.getByText('lc-kb, lc-other')).toBeVisible();
      expect(screen.getByRole('button', { name: 'Query configurations: lc-other' })).toBeVisible();

      // Act
      await user.click(screen.getByRole('button', { name: 'Remove lc-other' }));

      // Assert
      expect(
        screen.getAllByRole('spinbutton', { name: 'Maximum number of source chunks' }),
      ).toHaveLength(1);
    });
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
    expect(await screen.findByRole('heading', { level: 1, name: TITLE })).toBeInTheDocument();
  });
});
