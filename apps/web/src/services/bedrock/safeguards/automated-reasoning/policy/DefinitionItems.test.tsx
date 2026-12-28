import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../../test/test-utils';
import {
  buildResults,
  buildWorkflow,
  definition,
  POLICY_API,
  POLICY_ID,
  policySummary,
  WORKFLOW_ID,
} from '../../safeguards-test-data';
import type { PolicyDefinition } from '../../safeguards-types';

const PAGE_PATH = `/bedrock/automated-reasoning/${POLICY_ID}`;
const BUILDS_API = `${POLICY_API}/build-workflows`;
const DEFINITION_API = `${POLICY_API}/definition`;

const RULE = {
  id: 'A00000000001',
  expression: '(=> isPartTime (= monthlyAccrual 0))',
  alternateExpression: 'Part-time employees accrue nothing.',
};
const STORED: PolicyDefinition = definition({
  variables: [
    { name: 'monthlyAccrual', type: 'INT', description: 'Days per month' },
    { name: 'employment', type: 'EmploymentType', description: 'Kind of employment' },
  ],
  rules: [RULE],
});

function mockPolicyApi(routes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [`GET ${POLICY_API}`]: { body: { policy: policySummary() } },
    [`GET ${BUILDS_API}`]: { body: { buildWorkflows: [buildWorkflow()] } },
    [`GET ${BUILDS_API}/${WORKFLOW_ID}/results`]: { body: { results: buildResults() } },
    [`GET ${BUILDS_API}/${WORKFLOW_ID}/annotations`]: {
      body: { annotationSet: { hash: 'hash', annotations: [] } },
    },
    [`GET ${DEFINITION_API}`]: { body: { definition: STORED } },
    [`PUT ${DEFINITION_API}`]: { status: 204 },
    ...routes,
  });
}

/** What the page sent, without the parts that it has not (JSON leaves them out). */
function savedDefinitions(fetchMock: ReturnType<typeof mockApi>) {
  return getRequestBodies(fetchMock, 'PUT', DEFINITION_API) as Array<{
    definition: PolicyDefinition;
    loaded: PolicyDefinition;
  }>;
}

async function chooseAction(user: UserEvent, name: string, action: string): Promise<void> {
  await user.click(await screen.findByRole('button', { name: `Actions for ${name}` }));
  await user.click(await screen.findByRole('menuitem', { name: action }));
}

describe('DefinitionItems', () => {
  it('should add a rule to the definition that the page shows, and start no build', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPolicyApi();
    renderApp(PAGE_PATH);
    await user.click(await screen.findByRole('button', { name: 'Add rule' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add rule' });
    const save = within(dialog).getByRole('button', { name: 'Add rule' });

    // Act
    await user.click(save);
    const refusal = within(dialog).getByText('Enter the expression.');
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Expression' }),
      '(> monthlyAccrual 0)',
    );
    await user.click(save);

    // Assert
    expect(await screen.findByText(/^Rule [A-Z0-9]{12} was added\.$/)).toBeInTheDocument();
    expect(refusal).not.toBeInTheDocument();
    const [request] = savedDefinitions(fetchMock);
    expect(request?.loaded).toEqual(STORED);
    expect(request?.definition.rules).toEqual([
      RULE,
      { id: expect.stringMatching(/^[A-Z][A-Z0-9]{11}$/), expression: '(> monthlyAccrual 0)' },
    ]);
    expect(getRequestBodies(fetchMock, 'POST', BUILDS_API)).toEqual([]);
  });

  it('should open a rule from its ID and save its text', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPolicyApi();
    renderApp(PAGE_PATH);
    await user.click(await screen.findByRole('link', { name: RULE.id }));
    const dialog = await screen.findByRole('dialog', { name: `Edit rule ${RULE.id}` });
    const text = within(dialog).getByRole('textbox', { name: /^Rule in plain words/ });

    // Act
    await user.clear(text);
    await user.type(text, 'Part-timers accrue nothing.');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText(`Rule ${RULE.id} was updated.`)).toBeInTheDocument();
    expect(savedDefinitions(fetchMock)[0]?.definition.rules).toEqual([
      { ...RULE, alternateExpression: 'Part-timers accrue nothing.' },
    ]);
  });

  it('should send nothing for an edit without a change', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPolicyApi();
    renderApp(PAGE_PATH);
    await chooseAction(user, 'monthlyAccrual', 'Edit');

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));

    // Assert
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(savedDefinitions(fetchMock)).toEqual([]);
  });

  it('should add a variable of a custom type', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPolicyApi();
    renderApp(PAGE_PATH);
    await user.click(await screen.findByRole('button', { name: 'Add variable' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add variable' });

    // Act
    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'lastEmployment');
    await user.click(within(dialog).getByRole('button', { name: /^Type/ }));
    await user.click(await screen.findByRole('option', { name: 'EmploymentType' }));
    await user.type(within(dialog).getByRole('textbox', { name: 'Description' }), 'The last one');
    await user.click(within(dialog).getByRole('button', { name: 'Add variable' }));

    // Assert
    expect(await screen.findByText('Variable lastEmployment was added.')).toBeInTheDocument();
    expect(savedDefinitions(fetchMock)[0]?.definition.variables[2]).toEqual({
      name: 'lastEmployment',
      type: 'EmploymentType',
      description: 'The last one',
    });
  });

  it('should keep the name of a variable that rules use, and refuse to delete it', async () => {
    // Arrange
    const user = userEvent.setup();
    mockPolicyApi();
    renderApp(PAGE_PATH);
    await user.click(await screen.findByRole('button', { name: 'Actions for monthlyAccrual' }));
    const deleteItem = await screen.findByRole('menuitem', { name: 'Delete' });

    // Act
    await user.click(screen.getByRole('menuitem', { name: 'Edit' }));

    // Assert
    expect(deleteItem).toHaveAttribute('aria-disabled', 'true');
    const dialog = await screen.findByRole('dialog', { name: 'Edit variable monthlyAccrual' });
    expect(within(dialog).getByRole('textbox', { name: 'Name' })).toBeDisabled();
  });

  it('should rename a custom type for its variables too, and refuse the same value twice', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPolicyApi();
    renderApp(PAGE_PATH);
    await chooseAction(user, 'EmploymentType', 'Edit');
    const dialog = await screen.findByRole('dialog', { name: 'Edit custom type EmploymentType' });
    const save = within(dialog).getByRole('button', { name: 'Save changes' });
    const name = within(dialog).getByRole('textbox', { name: 'Name' });
    await user.clear(name);
    await user.type(name, 'Contract');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Add value' }));
    const newValue = within(dialog).getAllByRole('textbox', {
      name: 'Values Value',
    })[2] as HTMLElement;
    await user.type(newValue, 'FULL_TIME');
    await user.click(save);
    const refusal = await within(dialog).findByText('FULL_TIME is already in use.');
    await user.clear(newValue);
    await user.type(newValue, 'INTERN');
    await user.click(save);

    // Assert
    expect(await screen.findByText('Custom type Contract was updated.')).toBeInTheDocument();
    expect(refusal).not.toBeInTheDocument();
    const [request] = savedDefinitions(fetchMock);
    expect(request?.definition.types).toEqual([
      {
        name: 'Contract',
        description: 'Kind of employment',
        values: [{ value: 'FULL_TIME' }, { value: 'PART_TIME' }, { value: 'INTERN' }],
      },
    ]);
    expect(request?.definition.variables[1]?.type).toBe('Contract');
  });

  it('should delete a rule', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPolicyApi();
    renderApp(PAGE_PATH);
    await chooseAction(user, RULE.id, 'Delete');
    const dialog = await screen.findByRole('dialog', { name: 'Delete rule' });
    await user.type(within(dialog).getByRole('textbox'), 'delete');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(`Rule ${RULE.id} was deleted.`)).toBeInTheDocument();
    const [request] = savedDefinitions(fetchMock);
    expect(request?.definition.rules).toEqual([]);
    expect(request?.definition.variables).toHaveLength(2);
    expect(request?.loaded).toEqual(STORED);
  });

  it('should keep a change made elsewhere when the rule is saved again', async () => {
    // Arrange
    const user = userEvent.setup();
    const otherRule = { id: 'B00000000001', expression: 'true', alternateExpression: null };
    const changed = { ...STORED, rules: [RULE, otherRule] };
    const fetchMock = mockPolicyApi(
      changedElsewhere({
        read: `GET ${DEFINITION_API}`,
        save: `PUT ${DEFINITION_API}`,
        before: { definition: STORED },
        after: { definition: changed },
      }),
    );
    renderApp(PAGE_PATH);
    await user.click(await screen.findByRole('link', { name: RULE.id }));
    const dialog = await screen.findByRole('dialog', { name: `Edit rule ${RULE.id}` });
    const expression = within(dialog).getByRole('textbox', { name: 'Expression' });
    await user.clear(expression);
    await user.type(expression, 'false');
    const save = within(dialog).getByRole('button', { name: 'Save changes' });

    // Act
    await user.click(save);
    await within(dialog).findByText(/^The definition changed since you opened this page/);
    await user.click(save);

    // Assert
    expect(await screen.findByText(`Rule ${RULE.id} was updated.`)).toBeInTheDocument();
    expect(savedDefinitions(fetchMock)[1]).toEqual({
      definition: expect.objectContaining({
        rules: [
          { ...RULE, expression: 'false' },
          { id: otherRule.id, expression: 'true' },
        ],
      }),
      loaded: changed,
    });
  });

  it('should show what the emulator refuses in the dialog', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = `Rule "${RULE.id}" uses a name that is not defined.`;
    mockPolicyApi({
      [`PUT ${DEFINITION_API}`]: { status: 400, body: errorBody('ValidationException', message) },
    });
    renderApp(PAGE_PATH);
    await user.click(await screen.findByRole('link', { name: RULE.id }));
    const dialog = await screen.findByRole('dialog', { name: `Edit rule ${RULE.id}` });
    await user.type(within(dialog).getByRole('textbox', { name: 'Expression' }), ' x');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await within(dialog).findByText(message)).toBeInTheDocument();
  });
});
