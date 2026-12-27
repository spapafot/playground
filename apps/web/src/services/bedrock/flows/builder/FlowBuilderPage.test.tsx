import { fireEvent, screen, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  changedTwiceElsewhere,
  doubleClickAroundAnswer,
} from '../../components/bedrock-component-test-utils';
import { DEFINITION, flow, FLOW_API, FLOW_PATH } from '../flow-test-data';
import type { Flow, FlowDefinition } from '../flow-types';

const BUILDER_PATH = `${FLOW_PATH}/builder`;
const READ = `GET ${FLOW_API}`;
const SAVE = `PATCH ${FLOW_API}`;
const RUN_API = `${FLOW_API}/run`;

function mockFlow(stored: Flow, routes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({ [READ]: { body: { flow: stored } }, ...routes });
}

/** Answers a save with what was sent, as the API does. */
function savesFlow() {
  return ({ body }: { body: unknown }) => ({
    body: { flow: flow({ definition: (body as { definition: FlowDefinition }).definition }) },
  });
}

async function openNode(user: UserEvent, name: string) {
  await user.click(await screen.findByRole('button', { name: new RegExp(`^${name}`) }));
  return within(screen.getByRole('group', { name: new RegExp(`^${name}`) }));
}

async function addNode(user: UserEvent, type: string) {
  await user.click(await screen.findByRole('button', { name: 'Add node' }));
  await user.click(await screen.findByRole('menuitem', { name: new RegExp(`^${type}`) }));
}

async function choose(user: UserEvent, select: string | RegExp, option: string | RegExp) {
  const triggers = await screen.findAllByRole('button', { name: select });
  await user.click(triggers.at(-1)!);
  await user.click(await screen.findByRole('option', { name: option }));
}

describe('FlowBuilderPage', () => {
  it('should start a new flow with a prompt and ask for its model', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockFlow(flow({ definition: null, status: 'NotPrepared' }));
    renderApp(BUILDER_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save' }));

    // Assert
    expect(screen.getByText('Node Prompt_1: Select a model.')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Message' })).toHaveValue(
      'Write a short summary of {{topic}}.',
    );
    expect(getRequestBodies(fetchMock, 'PATCH', FLOW_API)).toEqual([]);
  });

  it('should add a node and connect it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockFlow(flow(), { [SAVE]: savesFlow() });
    renderApp(BUILDER_PATH);

    // Act
    await addNode(user, 'Inline code');
    fireEvent.change(screen.getByLabelText('Code of InlineCode_1'), {
      target: { value: 'codeInput.upper()' },
    });
    await user.click(screen.getByRole('button', { name: 'Add connection' }));
    await choose(user, /^From/, /FlowInput\.document/);
    await choose(user, /^To/, /InlineCode_1\.codeInput/);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Flow lc-flow saved.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', FLOW_API)).toEqual([
      {
        definition: {
          nodes: [
            ...DEFINITION.nodes!,
            {
              name: 'InlineCode_1',
              type: 'InlineCode',
              configuration: { inlineCode: { code: 'codeInput.upper()', language: 'Python_3' } },
              inputs: [{ name: 'codeInput', type: 'String', expression: '$.data' }],
              outputs: [{ name: 'response', type: 'String' }],
            },
          ],
          connections: [
            ...DEFINITION.connections!,
            {
              name: 'Connection_1',
              type: 'Data',
              source: 'FlowInput',
              target: 'InlineCode_1',
              configuration: { data: { sourceOutput: 'document', targetInput: 'codeInput' } },
            },
          ],
        },
        loaded: { definition: DEFINITION },
      },
    ]);
  });

  it('should connect a condition to the node that comes next', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockFlow(flow(), { [SAVE]: savesFlow() });
    renderApp(BUILDER_PATH);

    // Act
    await addNode(user, 'Condition');
    fireEvent.change(screen.getByRole('textbox', { name: 'Conditions Condition' }), {
      target: { value: 'conditionInput == "a"' },
    });
    await user.click(screen.getByRole('button', { name: 'Add connection' }));
    await choose(user, /^From/, /Condition_1 \/ default/);
    await choose(user, /^To/, 'FlowOutput');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Flow lc-flow saved.')).toBeInTheDocument();
    const [{ definition }] = getRequestBodies(fetchMock, 'PATCH', FLOW_API) as [
      { definition: FlowDefinition },
    ];
    expect(definition.nodes!.at(-1)!.configuration).toEqual({
      condition: {
        conditions: [
          { name: 'Condition_1', expression: 'conditionInput == "a"' },
          { name: 'default' },
        ],
      },
    });
    expect(definition.connections!.at(-1)).toEqual({
      name: 'Connection_1',
      type: 'Conditional',
      source: 'Condition_1',
      target: 'FlowOutput',
      configuration: { conditional: { condition: 'default' } },
    });
  });

  it('should show the messages of Bedrock next to the node and the connection', async () => {
    // Arrange
    const issue = { severity: 'Error', cause: null, node: null, connection: null };
    mockFlow(
      flow({
        status: 'Failed',
        validations: [
          { ...issue, message: 'Bad expression.', node: 'FlowOutput' },
          { ...issue, message: 'Wrong type.', connection: 'InputToOutput' },
          { ...issue, message: 'No start.' },
        ],
      }),
    );

    // Act
    renderApp(BUILDER_PATH);

    // Assert
    const output = await screen.findByRole('group', { name: /^FlowOutput/ });
    expect(within(output).getByText('Bad expression.')).toBeVisible();
    expect(screen.getByRole('textbox', { name: 'Connection name' })).toHaveAccessibleDescription(
      /Wrong type\./,
    );
    expect(screen.getByText('No start.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('should edit the definition as JSON and carry it over to the form', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockFlow(flow(), { [SAVE]: savesFlow() });
    renderApp(BUILDER_PATH);
    await user.click(await screen.findByRole('button', { name: 'JSON' }));
    const editor = screen.getByLabelText('Flow definition');
    const original = (editor as HTMLTextAreaElement).value;

    // Act
    fireEvent.change(editor, { target: { value: '{' } });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const isFormBlocked = screen.getByRole('button', { name: 'Form' }).hasAttribute('disabled');
    fireEvent.change(editor, {
      target: { value: original.replaceAll('FlowOutput', 'Finish') },
    });
    await user.click(screen.getByRole('button', { name: 'Form' }));
    const renamed = (await openNode(user, 'Finish')).getByRole('textbox', { name: 'Node name' });
    expect(renamed).toHaveValue('Finish');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(isFormBlocked).toBe(true);
    expect(await screen.findByText('Flow lc-flow saved.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', FLOW_API)).toEqual([
      {
        definition: JSON.parse(JSON.stringify(DEFINITION).replaceAll('FlowOutput', 'Finish')),
        loaded: { definition: DEFINITION },
      },
    ]);
  });

  it('should show what a second save replaces after a change elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const theirs: FlowDefinition = {
      ...DEFINITION,
      connections: [{ ...DEFINITION.connections![0]!, name: 'FromElsewhere' }],
    };
    const fetchMock = mockApi(
      changedElsewhere({
        read: READ,
        save: SAVE,
        before: { flow: flow() },
        after: { flow: flow({ definition: theirs }) },
        saved: { body: { flow: flow() } },
      }),
    );
    renderApp(BUILDER_PATH);
    const node = await openNode(user, 'FlowOutput');

    // Act
    fireEvent.change(node.getByRole('textbox', { name: 'Node name' }), {
      target: { value: 'Finish' },
    });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const storedText = await screen.findByLabelText('Stored flow definition');
    expect(storedText).toHaveTextContent('FromElsewhere');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Flow lc-flow saved.')).toBeInTheDocument();
    const bodies = getRequestBodies(fetchMock, 'PATCH', FLOW_API) as {
      loaded: { definition: FlowDefinition };
    }[];
    expect(bodies.map(({ loaded }) => loaded.definition)).toEqual([DEFINITION, theirs]);
  });

  it('should not save over a second change elsewhere with the end of a double click', async () => {
    // Arrange
    const user = userEvent.setup();
    const theirs = (name: string) => ({
      flow: flow({
        definition: { ...DEFINITION, connections: [{ ...DEFINITION.connections![0]!, name }] },
      }),
    });
    const fetchMock = mockApi(
      changedTwiceElsewhere({
        read: READ,
        save: SAVE,
        states: [{ flow: flow() }, theirs('TheirFirst'), theirs('TheirSecond')],
        saved: { body: { flow: flow() } },
      }),
    );
    renderApp(BUILDER_PATH);
    const node = await openNode(user, 'FlowOutput');
    fireEvent.change(node.getByRole('textbox', { name: 'Node name' }), {
      target: { value: 'Finish' },
    });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText(/TheirFirst/);

    // Act
    await doubleClickAroundAnswer('Save', 'TheirSecond');

    // Assert
    expect(getRequestBodies(fetchMock, 'PATCH', FLOW_API)).toHaveLength(2);
    expect(screen.getByText(/TheirSecond/)).toBeInTheDocument();
  });

  it('should save once for a double click', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockFlow(flow(), { [SAVE]: savesFlow() });
    renderApp(BUILDER_PATH);
    const node = await openNode(user, 'FlowOutput');
    fireEvent.change(node.getByRole('textbox', { name: 'Node name' }), {
      target: { value: 'Finish' },
    });

    // Act
    await doubleClickAroundAnswer('Save', 'Flow lc-flow saved.');

    // Assert
    expect(getRequestBodies(fetchMock, 'PATCH', FLOW_API)).toHaveLength(1);
    expect(screen.queryByText('The flow has no changes to save.')).not.toBeInTheDocument();
  });

  it('should run the saved flow and show its trace', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockFlow(flow(), {
      [`POST ${RUN_API}`]: {
        body: {
          run: {
            outputs: [{ nodeName: 'FlowOutput', content: 'hello' }],
            steps: [
              { nodeName: 'FlowInput', inputs: [], outputs: [{ name: 'document', content: 'hi' }] },
            ],
          },
        },
      },
    });
    renderApp(BUILDER_PATH);

    // Act
    await user.type(await screen.findByRole('textbox', { name: 'Input' }), 'hi');
    await user.click(screen.getByRole('button', { name: 'Run' }));
    const output = await screen.findByLabelText('Output of FlowOutput');
    await user.click(screen.getByRole('button', { name: 'Show trace' }));

    // Assert
    expect(output).toHaveTextContent('hello');
    expect(screen.getByLabelText('Output document')).toHaveTextContent('hi');
    expect(getRequestBodies(fetchMock, 'POST', RUN_API)).toEqual([{ input: 'hi' }]);
  });

  it('should ask for a save before a test and show why a run failed', async () => {
    // Arrange
    const user = userEvent.setup();
    mockFlow(flow(), {
      [`POST ${RUN_API}`]: {
        status: 400,
        body: errorBody('ValidationException', 'The function did not answer.'),
      },
    });
    renderApp(BUILDER_PATH);
    await user.type(await screen.findByRole('textbox', { name: 'Input' }), 'hi');

    // Act
    await user.click(screen.getByRole('button', { name: 'Run' }));
    const message = await screen.findByText('The function did not answer.');
    await addNode(user, 'Collector');

    // Assert
    expect(message).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('should keep the settings of a node that the emulator cannot run', async () => {
    // Arrange
    const user = userEvent.setup();
    const storage = {
      name: 'Store',
      type: 'Storage',
      configuration: { storage: { serviceConfiguration: { s3: { bucketName: 'lc-bucket' } } } },
    };
    const definition = { ...DEFINITION, nodes: [...DEFINITION.nodes!, storage] };
    const fetchMock = mockFlow(flow({ definition }), { [SAVE]: savesFlow() });
    renderApp(BUILDER_PATH);

    // Act
    const node = await openNode(user, 'Store');
    expect(node.getByText(/cannot run them/)).toBeInTheDocument();
    fireEvent.change(node.getByRole('textbox', { name: 'Node name' }), {
      target: { value: 'Archive' },
    });
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Flow lc-flow saved.')).toBeInTheDocument();
    const [{ definition: sent }] = getRequestBodies(fetchMock, 'PATCH', FLOW_API) as [
      { definition: FlowDefinition },
    ];
    expect(sent.nodes!.at(-1)).toEqual({ ...storage, name: 'Archive' });
  });

  it('should take the variables of a prompt from Prompt Management as inputs', async () => {
    // Arrange
    const user = userEvent.setup();
    const logError = vi.spyOn(console, 'error');
    const prompt = {
      id: 'PROMPT1234',
      arn: 'arn:aws:bedrock:us-east-1:000000000000:prompt/PROMPT1234',
      name: 'lc-prompt',
      version: 'DRAFT',
      template: { type: 'TEXT', system: '', messages: [], variables: ['title'] },
    };
    const fetchMock = mockFlow(flow(), {
      [SAVE]: savesFlow(),
      'GET /api/bedrock/prompts': { body: { prompts: [prompt] } },
      'GET /api/bedrock/prompts/PROMPT1234/versions': {
        body: { versions: [{ ...prompt, version: '1' }] },
      },
      'GET /api/bedrock/prompts/PROMPT1234': { body: { prompt } },
      'GET /api/bedrock/prompts/PROMPT1234/versions/1': { body: { prompt } },
    });
    renderApp(BUILDER_PATH);

    // Act
    await addNode(user, 'Prompt');
    await user.click(screen.getByRole('radio', { name: 'Use a prompt from Prompt Management' }));
    await choose(user, /^Prompt from Prompt Management/, 'lc-prompt');
    await choose(user, /^Prompt version/, 'Version 1');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Flow lc-flow saved.')).toBeInTheDocument();
    const [{ definition }] = getRequestBodies(fetchMock, 'PATCH', FLOW_API) as [
      { definition: FlowDefinition },
    ];
    expect(definition.nodes!.at(-1)).toMatchObject({
      configuration: {
        prompt: { sourceConfiguration: { resource: { promptArn: `${prompt.arn}:1` } } },
      },
      inputs: [{ name: 'title', type: 'String', expression: '$.data' }],
    });
    expect(logError).not.toHaveBeenCalled();
  });
});
