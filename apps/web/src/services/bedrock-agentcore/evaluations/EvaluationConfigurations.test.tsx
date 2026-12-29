import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  CONFIGURATION_ID,
  CONFIGURATION_NAME,
  createBuiltInEvaluator,
  createConfiguration,
  createEvaluator,
  EVALUATIONS_API,
  EVALUATOR_ID,
  EVALUATOR_NAME,
  ROLE_ARN,
  UPDATED_AT,
} from './evaluations-test-data';
import type { EvaluationConfiguration } from './evaluations-types';

const PAGE = '/bedrock-agentcore/evaluations';
const LIST_PAGE = `${PAGE}?tab=evaluation-configurations`;
const DETAILS_PAGE = `${PAGE}/evaluation-configurations/${CONFIGURATION_ID}`;
const PATCH_CONFIGURATION = `PATCH ${EVALUATIONS_API.configuration}`;
const loaded = { updatedAt: UPDATED_AT };

const FORM_ROUTES = {
  [EVALUATIONS_API.evaluators]: {
    body: { evaluators: [createBuiltInEvaluator('Builtin.Correctness'), createEvaluator()] },
  },
  '/api/bedrock-agentcore/service-roles': {
    body: {
      roles: [
        {
          name: 'lc-evaluations',
          arn: ROLE_ARN,
          servicePrincipals: ['bedrock-agentcore.amazonaws.com'],
          createdAt: null,
        },
      ],
    },
  },
};

const save = () => screen.getByRole('button', { name: 'Save changes' });
const sampling = () => screen.getByRole('textbox', { name: 'Sampling rate' });

function mockConfiguration(evaluationConfiguration: EvaluationConfiguration) {
  return mockApi({
    ...FORM_ROUTES,
    [EVALUATIONS_API.configuration]: { body: { evaluationConfiguration } },
    [PATCH_CONFIGURATION]: { body: { evaluationConfiguration } },
  });
}

/** Typing a long text key by key takes seconds in a form of this size. */
async function fill(user: UserEvent, field: HTMLElement, text: string): Promise<void> {
  await user.click(field);
  await user.paste(text);
}

describe('Evaluation configurations tab', () => {
  it('should disable the selected configuration and offer to enable it afterwards', async () => {
    // Arrange
    const user = userEvent.setup();
    let isEnabled = true;
    const fetchMock = mockApi({
      [EVALUATIONS_API.configurations]: () => ({
        body: { evaluationConfigurations: [createConfiguration({ isEnabled })] },
      }),
      [PATCH_CONFIGURATION]: () => {
        isEnabled = false;
        return { body: { evaluationConfiguration: createConfiguration({ isEnabled }) } };
      },
    });
    renderApp(LIST_PAGE);
    expect(await screen.findByText(/samples no traces/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Enable/Disable' })).toBeDisabled();

    // Act
    await user.click(await screen.findByRole('radio', { name: `Select ${CONFIGURATION_NAME}` }));
    await user.click(screen.getByRole('button', { name: 'Disable' }));

    // Assert
    expect(
      await screen.findByText(`Evaluation configuration ${CONFIGURATION_NAME} disabled.`),
    ).toBeVisible();
    expect(await screen.findByRole('button', { name: 'Enable' })).toBeEnabled();
    expect(getRequestBodies(fetchMock, 'PATCH', EVALUATIONS_API.configuration)).toEqual([
      { isEnabled: false },
    ]);
  });

  it('should not enable the configuration again with the second click of a double click', async () => {
    // Arrange
    const user = userEvent.setup();
    let isEnabled = true;
    const fetchMock = mockApi({
      [EVALUATIONS_API.configurations]: () => ({
        body: { evaluationConfigurations: [createConfiguration({ isEnabled })] },
      }),
      [PATCH_CONFIGURATION]: () => {
        isEnabled = false;
        return { body: { evaluationConfiguration: createConfiguration({ isEnabled }) } };
      },
    });
    renderApp(LIST_PAGE);
    await user.click(await screen.findByRole('radio', { name: `Select ${CONFIGURATION_NAME}` }));
    await user.click(screen.getByRole('button', { name: 'Disable' }));

    // Act: the list was already read again when the second click arrives
    fireEvent.click(await screen.findByRole('button', { name: 'Enable' }), { detail: 2 });

    // Assert
    expect(await screen.findByRole('button', { name: 'Enable' })).toBeEnabled();
    expect(getRequestBodies(fetchMock, 'PATCH', EVALUATIONS_API.configuration)).toEqual([
      { isEnabled: false },
    ]);
  });

  it('should offer no change while the service works on the last one', async () => {
    const user = userEvent.setup();
    const evaluationConfigurations = [createConfiguration({ status: 'UPDATING' })];
    mockApi({ [EVALUATIONS_API.configurations]: { body: { evaluationConfigurations } } });
    renderApp(LIST_PAGE);
    await user.click(await screen.findByRole('radio', { name: `Select ${CONFIGURATION_NAME}` }));
    for (const name of [/^Edit/, /^Delete/, /^Disable/]) {
      expect(screen.getByRole('button', { name })).toHaveAttribute('aria-disabled', 'true');
    }
  });
});

describe('Create evaluation configuration', () => {
  it('should ask for the missing values and create a disabled configuration', async () => {
    // Arrange
    const user = userEvent.setup();
    const evaluationConfiguration = createConfiguration();
    const fetchMock = mockApi({
      ...FORM_ROUTES,
      [`POST ${EVALUATIONS_API.configurations}`]: {
        status: 201,
        body: { evaluationConfiguration },
      },
      [EVALUATIONS_API.configuration]: { body: { evaluationConfiguration } },
      'POST /api/bedrock-agentcore/service-roles': {
        status: 201,
        body: { role: { arn: ROLE_ARN } },
      },
    });
    renderApp(`${PAGE}/evaluation-configurations/create`);
    await screen.findByRole('heading', { level: 1, name: 'Create evaluation configuration' });
    const submit = screen.getByRole('button', { name: 'Create evaluation configuration' });
    const evaluationName = screen.getByRole('textbox', { name: 'Evaluation name' });
    expect(evaluationName).toHaveDisplayValue(/^evaluation_quick_start_/);
    await user.clear(evaluationName);
    await user.click(submit);
    expect(screen.getByText('Enter a name.')).toBeVisible();
    expect(screen.getByText('Enter the service name of the agent.')).toBeVisible();
    expect(screen.getByText('Enter at least one.')).toBeVisible();

    // Act
    await fill(user, evaluationName, CONFIGURATION_NAME);
    await user.click(screen.getByRole('checkbox', { name: /^Enable this evaluation/ }));
    await fill(user, screen.getByRole('textbox', { name: 'Service name' }), 'shop.DEFAULT');
    await user.click(
      screen.getByRole('radio', { name: 'Define with a Cloudwatch log group prefix' }),
    );
    await fill(
      user,
      screen.getByRole('textbox', { name: 'Cloudwatch log group prefix' }),
      '/aws/shop',
    );
    await user.click(screen.getByRole('button', { name: 'Add Cloudwatch log group prefix' }));
    expect(screen.getByText('You can add 3 more Cloudwatch log group prefixes')).toBeVisible();
    await fill(
      user,
      screen.getByRole('textbox', { name: 'Cloudwatch log group prefix 2' }),
      '/aws/other',
    );
    await user.click(await screen.findByRole('checkbox', { name: `Select ${EVALUATOR_NAME}` }));
    await user.click(screen.getByRole('checkbox', { name: 'Correctness' }));
    expect(screen.getByText('Select evaluators (2 selected)')).toBeVisible();
    expect(screen.getByText('Response quality evaluators (1 selected)')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Add filter' }));
    const filterKey = screen.getByPlaceholderText('Enter key');
    await fill(user, filterKey, 'the tier');
    await fill(user, screen.getByPlaceholderText('Enter value'), 'gold');
    await user.click(submit);
    expect(
      screen.getByText('Use letters, numbers and the characters . _ - in a key.'),
    ).toBeVisible();
    await user.clear(filterKey);
    await fill(user, filterKey, 'tier');
    await user.click(submit);

    // Assert
    await screen.findByText(`Evaluation ${CONFIGURATION_ID} created successfully`);
    expect(getRequestBodies(fetchMock, 'POST', EVALUATIONS_API.configurations)).toEqual([
      {
        name: CONFIGURATION_NAME,
        serviceNames: ['shop.DEFAULT'],
        logGroupNames: [],
        logGroupNamePrefixes: ['/aws/shop', '/aws/other'],
        evaluatorIds: [EVALUATOR_ID, 'Builtin.Correctness'],
        samplingPercentage: 10,
        sessionTimeoutMinutes: 5,
        filters: [{ key: 'tier', operator: 'Equals', value: 'gold' }],
        roleArn: ROLE_ARN,
        isEnabled: false,
      },
    ]);
  });
});

describe('Edit evaluation configuration', () => {
  async function openForm(): Promise<void> {
    renderApp(`${DETAILS_PAGE}/edit`);
    await screen.findByRole('heading', { level: 1, name: `Edit ${CONFIGURATION_NAME}` });
  }

  it('should send only the settings that the user changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockConfiguration(createConfiguration({ otherSettings: ['insights'] }));
    await openForm();
    expect(screen.getByText(/insights\. They stay as they are/)).toBeVisible();

    // Act
    fireEvent.change(sampling(), { target: { value: '20' } });
    await user.click(
      screen.getByRole('radio', { name: 'Define with a Cloudwatch log group prefix' }),
    );
    await user.click(save());

    // Assert
    await screen.findByText(`Evaluation configuration ${CONFIGURATION_NAME} updated.`);
    expect(getRequestBodies(fetchMock, 'PATCH', EVALUATIONS_API.configuration)).toEqual([
      {
        samplingPercentage: 20,
        logGroupNames: [],
        logGroupNamePrefixes: ['/aws/shop'],
        loaded,
      },
    ]);
  });

  it('should say that an evaluator was deleted, in the form and on the page', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...FORM_ROUTES,
      [EVALUATIONS_API.evaluators]: { body: { evaluators: [] } },
      [EVALUATIONS_API.configuration]: {
        body: {
          evaluationConfiguration: createConfiguration({
            evaluatorIds: ['Builtin.Correctness', EVALUATOR_ID],
          }),
        },
      },
    });

    // Act and assert
    await openForm();
    const name = `${EVALUATOR_ID} (deleted)`;
    const deleted = () => screen.getByRole('checkbox', { name });
    expect(await screen.findByRole('checkbox', { name })).toBeChecked();
    expect(screen.queryByText('Builtin.Correctness (deleted)')).toBeNull();
    // It can come back after it was taken away
    await user.click(deleted());
    expect(deleted()).not.toBeChecked();
    await user.click(deleted());
    expect(deleted()).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await screen.findByRole('heading', { level: 1, name: CONFIGURATION_NAME });
    expect(await screen.findByText(`${EVALUATOR_ID} (deleted)`)).toBeVisible();
    expect(screen.queryByRole('link', { name: EVALUATOR_ID })).toBeNull();
  });

  it('should send nothing without a change, even for values that the form would refuse', async () => {
    const user = userEvent.setup();
    const fetchMock = mockConfiguration(
      createConfiguration({ serviceNames: [], evaluatorIds: [] }),
    );
    await openForm();
    await user.click(save());
    await screen.findByRole('heading', { level: 1, name: CONFIGURATION_NAME });
    expect(getRequestBodies(fetchMock, 'PATCH', EVALUATIONS_API.configuration)).toEqual([]);
  });

  it('should put the changes on top of what was saved elsewhere meanwhile', async () => {
    // Arrange
    const user = userEvent.setup();
    const later = '2026-12-22T10:00:00.000Z';
    const fetchMock = mockApi({
      ...FORM_ROUTES,
      ...changedElsewhere({
        read: EVALUATIONS_API.configuration,
        save: PATCH_CONFIGURATION,
        before: { evaluationConfiguration: createConfiguration() },
        after: {
          evaluationConfiguration: createConfiguration({
            updatedAt: later,
            logGroupNames: [],
            logGroupNamePrefixes: ['/aws/newer'],
            // The form would refuse an empty value, but the user did not touch the filters
            filters: [{ key: 'user', operator: 'Equals', value: '' }],
          }),
        },
        saved: { status: 200, body: { evaluationConfiguration: createConfiguration() } },
      }),
    });
    await openForm();
    fireEvent.change(sampling(), { target: { value: '20' } });

    // Act
    await user.click(save());
    await screen.findByText('The evaluation configuration changed since you opened this page');
    expect(screen.getByText(/Saving again stores the form as you see it/)).toBeVisible();
    expect(sampling()).toHaveValue('20');
    expect(screen.getByRole('textbox', { name: 'Cloudwatch log group prefix' })).toHaveValue(
      '/aws/newer',
    );
    await user.click(save());

    // Assert
    await screen.findByText(`Evaluation configuration ${CONFIGURATION_NAME} updated.`);
    expect(getRequestBodies(fetchMock, 'PATCH', EVALUATIONS_API.configuration)).toEqual([
      { samplingPercentage: 20, loaded },
      { samplingPercentage: 20, loaded: { updatedAt: later } },
    ]);
  });

  it('should not send an emptied description that somebody else added meanwhile', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...FORM_ROUTES,
      ...changedElsewhere({
        read: EVALUATIONS_API.configuration,
        save: PATCH_CONFIGURATION,
        before: { evaluationConfiguration: createConfiguration({ description: null }) },
        after: { evaluationConfiguration: createConfiguration({ description: 'Theirs' }) },
      }),
    });
    await openForm();
    fireEvent.change(sampling(), { target: { value: '20' } });
    await user.click(save());
    await screen.findByText('The evaluation configuration changed since you opened this page');
    const description = screen.getByRole('textbox', { name: /^Description/ });
    expect(description).toHaveValue('Theirs');

    // Act
    await user.clear(description);
    await user.click(save());

    // Assert
    expect(screen.getByText(/^The service cannot remove a description/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', EVALUATIONS_API.configuration)).toHaveLength(1);
  });
});

describe('Evaluation configuration details', () => {
  it('should show the filters and delete the configuration', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [EVALUATIONS_API.configurations]: { body: { evaluationConfigurations: [] } },
      [EVALUATIONS_API.configuration]: {
        body: {
          evaluationConfiguration: createConfiguration({
            evaluatorIds: ['Builtin.Correctness', EVALUATOR_ID],
          }),
        },
      },
      [`DELETE ${EVALUATIONS_API.configuration}`]: { status: 204 },
    });
    renderApp(DETAILS_PAGE);
    const filters = within(await screen.findByRole('table', { name: 'Filters' }));
    expect(filters.getByRole('row', { name: 'tokens Greater than 100' })).toBeVisible();
    expect(screen.getByText('30 minutes')).toBeVisible();
    expect(await screen.findByText('Correctness')).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Correctness' })).toBeNull();
    expect(screen.getByRole('link', { name: '/aws/shop' })).toHaveAttribute(
      'href',
      '/cloudwatch/log-groups/%2Faws%2Fshop',
    );
    expect(screen.getByRole('button', { name: 'Disable evaluation' })).toBeEnabled();
    expect(screen.getByRole('link', { name: EVALUATOR_ID })).toHaveAttribute(
      'href',
      `${PAGE}/evaluators/${EVALUATOR_ID}`,
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Delete evaluation configuration' }),
    );
    await fill(user, dialog.getByRole('textbox'), 'confirm');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    await screen.findByText(`Evaluation configuration ${CONFIGURATION_NAME} was deleted.`);
    expect(await screen.findByText('No evaluations available')).toBeVisible();
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'DELETE', EVALUATIONS_API.configuration)).toHaveLength(1),
    );
  });

  it('should say why the service could not set a configuration up', async () => {
    const failureReason = 'The role cannot be assumed.';
    mockApi({
      [EVALUATIONS_API.configuration]: {
        body: {
          evaluationConfiguration: createConfiguration({ status: 'CREATE_FAILED', failureReason }),
        },
      },
    });
    renderApp(DETAILS_PAGE);
    expect(await screen.findByText(failureReason)).toBeVisible();
  });

  it('should say that a configuration does not exist', async () => {
    mockApi({
      [EVALUATIONS_API.configuration]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'Not found'),
      },
    });
    renderApp(DETAILS_PAGE);
    expect(await screen.findByText('Evaluation configuration not found')).toBeVisible();
  });
});
