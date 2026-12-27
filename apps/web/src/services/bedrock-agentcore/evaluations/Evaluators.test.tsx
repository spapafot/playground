import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createBuiltInEvaluator,
  createEvaluator,
  createJudge,
  EVALUATIONS_API,
  EVALUATOR_ID,
  EVALUATOR_NAME,
  FUNCTION_ARN,
  UPDATED_AT,
} from './evaluations-test-data';
import type { Evaluator } from './evaluations-types';

const PAGE = '/bedrock-agentcore/evaluations';
const LIST_PAGE = `${PAGE}?tab=evaluators`;
const DETAILS_PAGE = `${PAGE}/evaluators/${EVALUATOR_ID}`;
const loaded = { updatedAt: UPDATED_AT };

const save = () => screen.getByRole('button', { name: 'Save changes' });
const instructions = () => screen.getByRole('textbox', { name: 'Instructions' });

function mockEvaluator(evaluator: Evaluator) {
  return mockApi({
    [EVALUATIONS_API.evaluator]: { body: { evaluator } },
    [`PATCH ${EVALUATIONS_API.evaluator}`]: { body: { evaluator } },
  });
}

describe('Custom evaluators tab', () => {
  it('should offer no change to a built-in evaluator and delete a custom one', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi({
      [EVALUATIONS_API.evaluators]: () => ({
        body: {
          evaluators: [
            createBuiltInEvaluator('Builtin.Correctness'),
            ...(isDeleted ? [] : [createEvaluator()]),
          ],
        },
      }),
      [`DELETE ${EVALUATIONS_API.evaluator}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(LIST_PAGE);
    const builtIn = within(await screen.findByRole('row', { name: /Builtin\.Correctness/ }));
    expect(builtIn.queryByRole('link')).toBeNull();
    expect(screen.getByText(/its evaluations call no model or function/)).toBeVisible();

    // Act and assert
    await user.click(builtIn.getByRole('radio'));
    expect(screen.getByRole('button', { name: /^Edit/ })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('button', { name: /^Delete/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.click(screen.getByRole('radio', { name: `Select ${EVALUATOR_NAME}` }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Delete evaluator' }));
    await user.type(dialog.getByRole('textbox'), 'delete');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText(`Evaluator ${EVALUATOR_NAME} was deleted.`)).toBeVisible();
    await waitFor(() => expect(screen.queryByText(EVALUATOR_NAME)).toBeNull());
  });

  it('should not edit a selected evaluator that was locked meanwhile', async () => {
    // Arrange
    const user = userEvent.setup();
    let isLocked = false;
    mockApi({
      [EVALUATIONS_API.evaluators]: () => ({
        body: { evaluators: [createEvaluator({ isLocked })] },
      }),
    });
    renderApp(LIST_PAGE);
    await user.click(await screen.findByRole('radio', { name: `Select ${EVALUATOR_NAME}` }));
    expect(screen.getByRole('button', { name: 'Edit' })).toBeEnabled();

    // Act
    isLocked = true;
    await user.click(screen.getByRole('button', { name: 'Refresh evaluators' }));

    // Assert
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^Edit/ })).toHaveAttribute(
        'aria-disabled',
        'true',
      ),
    );
  });
});

describe('Create custom evaluator', () => {
  async function openForm(): Promise<HTMLElement> {
    renderApp(`${PAGE}/evaluators/create`);
    await screen.findByRole('heading', { level: 1, name: 'Create custom evaluator' });
    return screen.getByRole('button', { name: 'Create custom evaluator' });
  }

  it('should ask for the missing values and create a judge with a numerical scale', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`POST ${EVALUATIONS_API.evaluators}`]: {
        status: 201,
        body: { evaluator: createEvaluator() },
      },
      [EVALUATIONS_API.evaluator]: { body: { evaluator: createEvaluator() } },
    });
    const submit = await openForm();
    await user.click(submit);
    expect(screen.getByText('Enter the instructions.')).toBeVisible();
    expect(screen.getAllByText('Enter a label.')).toHaveLength(2);

    // Act
    await user.type(screen.getByRole('textbox', { name: 'Name' }), EVALUATOR_NAME);
    fireEvent.change(instructions(), { target: { value: 'Judge it' } });
    expect(screen.getByText('Use at least one of the placeholders of this level.')).toBeVisible();
    fireEvent.change(instructions(), { target: { value: 'Judge {assistant_turn}' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Model' }), {
      target: { value: 'lc.model' },
    });
    await user.type(screen.getByRole('textbox', { name: 'Temperature - optional' }), '0.5');
    const [removeFirst] = screen.getAllByRole('button', { name: /^Remove level/ });
    await user.click(removeFirst as HTMLElement);
    await user.type(screen.getByRole('textbox', { name: 'Rating levels Value' }), '1');
    await user.type(screen.getByRole('textbox', { name: 'Rating levels Label' }), 'Good');
    await user.click(submit);

    // Assert
    expect(await screen.findByText(`Evaluator ${EVALUATOR_NAME} created.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', EVALUATIONS_API.evaluators)).toEqual([
      {
        name: EVALUATOR_NAME,
        level: 'TRACE',
        judge: {
          instructions: 'Judge {assistant_turn}',
          modelId: 'lc.model',
          maxTokens: null,
          temperature: 0.5,
          topP: null,
          ratingScale: { type: 'NUMERICAL', levels: [{ label: 'Good', definition: '', value: 1 }] },
        },
      },
    ]);
    expect(await screen.findByText('Is the tone right?')).toBeVisible();
  });

  it('should create an evaluator that calls a Lambda function', async () => {
    // Arrange
    const user = userEvent.setup();
    const evaluator = createEvaluator({
      judge: null,
      lambda: { functionArn: FUNCTION_ARN, timeoutSeconds: null },
    });
    const fetchMock = mockApi({
      [`POST ${EVALUATIONS_API.evaluators}`]: { status: 201, body: { evaluator } },
      [EVALUATIONS_API.evaluator]: { body: { evaluator } },
    });
    const submit = await openForm();

    // Act
    await user.type(screen.getByRole('textbox', { name: 'Name' }), EVALUATOR_NAME);
    await user.click(screen.getByRole('radio', { name: /Code-based/ }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Lambda function' }), {
      target: { value: FUNCTION_ARN },
    });
    await user.click(submit);

    // Assert
    await screen.findByText(`Evaluator ${EVALUATOR_NAME} created.`);
    expect(getRequestBodies(fetchMock, 'POST', EVALUATIONS_API.evaluators)).toEqual([
      {
        name: EVALUATOR_NAME,
        level: 'TRACE',
        lambda: { functionArn: FUNCTION_ARN, timeoutSeconds: null },
      },
    ]);
  });
});

describe('Edit evaluator', () => {
  async function openForm(): Promise<void> {
    renderApp(`${DETAILS_PAGE}/edit`);
    await screen.findByRole('heading', { level: 1, name: `Edit ${EVALUATOR_NAME}` });
  }

  const description = () => screen.getByRole('textbox', { name: 'Description - optional' });

  it('should send only the settings that the user changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockEvaluator(
      createEvaluator({ judge: createJudge({ otherSettings: ['stopSequences'] }) }),
    );
    await openForm();
    expect(screen.getByText(/stop sequences\. They stay as they are/)).toBeVisible();

    // Act
    await user.clear(screen.getByRole('textbox', { name: 'Maximum tokens - optional' }));
    await user.click(save());

    // Assert
    await screen.findByText(`Evaluator ${EVALUATOR_NAME} updated.`);
    expect(getRequestBodies(fetchMock, 'PATCH', EVALUATIONS_API.evaluator)).toEqual([
      { judge: { maxTokens: null }, loaded },
    ]);
  });

  it('should send nothing without a change', async () => {
    const user = userEvent.setup();
    const fetchMock = mockEvaluator(createEvaluator());
    await openForm();
    await user.click(save());
    await screen.findByRole('heading', { level: 1, name: EVALUATOR_NAME });
    expect(getRequestBodies(fetchMock, 'PATCH', EVALUATIONS_API.evaluator)).toEqual([]);
  });

  it('should save a description beside a model and a scale that have no fields', async () => {
    // Arrange
    const user = userEvent.setup();
    const judge = createJudge({ modelId: null, ratingScale: null, maxTokens: null });
    const fetchMock = mockEvaluator(createEvaluator({ judge }));
    await openForm();
    expect(screen.queryByRole('combobox', { name: 'Model' })).toBeNull();
    expect(screen.getByText(/no fields for the rating scale of this evaluator/)).toBeVisible();

    // Act
    fireEvent.change(description(), { target: { value: 'New' } });
    await user.click(save());

    // Assert
    await screen.findByText(`Evaluator ${EVALUATOR_NAME} updated.`);
    expect(getRequestBodies(fetchMock, 'PATCH', EVALUATIONS_API.evaluator)).toEqual([
      { description: 'New', loaded },
    ]);
  });

  it('should check the stored instructions again for another level', async () => {
    const user = userEvent.setup();
    const fetchMock = mockEvaluator(createEvaluator());
    await openForm();
    await user.click(screen.getByRole('radio', { name: 'Session' }));
    await user.click(save());
    expect(screen.getByText('Use at least one of the placeholders of this level.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', EVALUATIONS_API.evaluator)).toEqual([]);
  });

  it('should put the changes on top of what was saved elsewhere meanwhile', async () => {
    // Arrange
    const user = userEvent.setup();
    const later = '2026-12-22T10:00:00.000Z';
    const fetchMock = mockApi({
      ...changedElsewhere({
        read: EVALUATIONS_API.evaluator,
        save: `PATCH ${EVALUATIONS_API.evaluator}`,
        before: { evaluator: createEvaluator() },
        after: {
          evaluator: createEvaluator({
            updatedAt: later,
            judge: createJudge({ instructions: 'Newer {context}' }),
          }),
        },
        saved: { status: 200, body: { evaluator: createEvaluator() } },
      }),
    });
    await openForm();
    fireEvent.change(description(), { target: { value: 'Mine' } });

    // Act
    await user.click(save());
    await screen.findByText('The evaluator changed since you opened this page');
    expect(description()).toHaveValue('Mine');
    expect(instructions()).toHaveValue('Newer {context}');
    await user.click(save());

    // Assert
    await screen.findByText(`Evaluator ${EVALUATOR_NAME} updated.`);
    expect(getRequestBodies(fetchMock, 'PATCH', EVALUATIONS_API.evaluator)).toEqual([
      { description: 'Mine', loaded },
      { description: 'Mine', loaded: { updatedAt: later } },
    ]);
  });

  it('should not send an emptied description that somebody else added meanwhile', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      changedElsewhere({
        read: EVALUATIONS_API.evaluator,
        save: `PATCH ${EVALUATIONS_API.evaluator}`,
        before: { evaluator: createEvaluator({ description: null }) },
        after: { evaluator: createEvaluator({ description: 'Theirs' }) },
      }),
    );
    await openForm();
    fireEvent.change(instructions(), { target: { value: 'Mine {context}' } });
    await user.click(save());
    await screen.findByText('The evaluator changed since you opened this page');
    expect(description()).toHaveValue('Theirs');

    // Act
    await user.clear(description());
    await user.click(save());

    // Assert
    expect(screen.getByText(/^The service cannot remove a description/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', EVALUATIONS_API.evaluator)).toHaveLength(1);
  });

  it('should save the whole judge when the evaluator was given a function elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const later = '2026-12-22T10:00:00.000Z';
    const fetchMock = mockApi({
      ...changedElsewhere({
        read: EVALUATIONS_API.evaluator,
        save: `PATCH ${EVALUATIONS_API.evaluator}`,
        before: { evaluator: createEvaluator() },
        after: {
          evaluator: createEvaluator({
            updatedAt: later,
            judge: null,
            lambda: { functionArn: FUNCTION_ARN, timeoutSeconds: 30 },
          }),
        },
        saved: { status: 200, body: { evaluator: createEvaluator() } },
      }),
    });
    await openForm();
    fireEvent.change(instructions(), { target: { value: 'Mine {context}' } });

    // Act
    await user.click(save());
    expect(await screen.findByText('Evaluator type: Code-based')).toBeVisible();
    expect(screen.getByText(`Lambda function: ${FUNCTION_ARN}`)).toBeVisible();
    expect(screen.getByText('Instructions: none')).toBeVisible();
    expect(instructions()).toHaveValue('Mine {context}');
    await user.click(save());

    // Assert
    await screen.findByText(`Evaluator ${EVALUATOR_NAME} updated.`);
    const { modelId, ratingScale } = createJudge();
    expect(getRequestBodies(fetchMock, 'PATCH', EVALUATIONS_API.evaluator).at(-1)).toMatchObject({
      judge: {
        instructions: 'Mine {context}',
        modelId,
        ratingScale,
      },
      loaded: { updatedAt: later },
    });
  });

  it('should say why a locked evaluator was not saved', async () => {
    const user = userEvent.setup();
    const reason = 'It is referenced by an active online evaluation configuration.';
    mockApi({
      [EVALUATIONS_API.evaluator]: { body: { evaluator: createEvaluator() } },
      [`PATCH ${EVALUATIONS_API.evaluator}`]: {
        status: 409,
        body: errorBody('ConflictException', reason),
      },
    });
    await openForm();
    fireEvent.change(description(), { target: { value: 'New' } });
    await user.click(save());
    expect(await screen.findByText(reason)).toBeVisible();
    expect(description()).toHaveValue('New');
  });
});

describe('Evaluator details', () => {
  it('should show the scale and keep a locked evaluator from being edited', async () => {
    mockApi({
      [EVALUATIONS_API.evaluator]: { body: { evaluator: createEvaluator({ isLocked: true }) } },
    });
    renderApp(DETAILS_PAGE);
    const scale = within(await screen.findByRole('table', { name: 'Rating scale' }));
    expect(scale.getByRole('row', { name: '1 Good Polite' })).toBeVisible();
    expect(screen.getByText('Judge {assistant_turn}')).toBeVisible();
    expect(screen.getByRole('button', { name: /^Edit/ })).toHaveAttribute('aria-disabled', 'true');
  });

  it('should say that an evaluator does not exist', async () => {
    mockApi({
      [EVALUATIONS_API.evaluator]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'Not found'),
      },
    });
    renderApp(DETAILS_PAGE);
    expect(await screen.findByText('Evaluator not found')).toBeVisible();
  });
});
