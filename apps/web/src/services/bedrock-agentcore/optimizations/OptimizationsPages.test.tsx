import { fireEvent, screen, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  AB_TEST_ID,
  AB_TEST_NAME,
  BUNDLE_ARN,
  BUNDLE_ID,
  createAbTest,
  EVALUATION_ARN,
  EVALUATION_ID,
  FORM_ROUTES,
  GATEWAY_ID,
  GATEWAY_NAME,
  OLD_VERSION_ID,
  OPTIMIZATIONS_API,
  OTHER_EVALUATION_ARN,
  ROLE_ARN,
  VERSION_ID,
} from './optimizations-test-data';
import type { AbTest } from './optimizations-types';

const PAGE = '/bedrock-agentcore/optimizations';
const DETAILS_PAGE = `${PAGE}/ab-tests/${AB_TEST_ID}`;
const PATCH_AB_TEST = `PATCH ${OPTIMIZATIONS_API.abTest}`;
const LIMITATION = /splits no traffic between the variants and computes no results/;

const BOTH = {
  type: 'TARGET_AND_BUNDLE',
  targetName: 'stable',
  bundleArn: BUNDLE_ARN,
  versionId: VERSION_ID,
} as const;

const button = (name: string) => screen.getByRole('button', { name });
const traffic = () => screen.getByRole('textbox', { name: 'Traffic for the variant (%)' });

async function choose(user: UserEvent, label: RegExp, option: string): Promise<void> {
  await user.click(screen.getByRole('button', { name: label }));
  await user.click(await screen.findByRole('option', { name: new RegExp(`^${option}`) }));
}

async function confirmDeletion(user: UserEvent): Promise<void> {
  const dialog = within(await screen.findByRole('dialog', { name: 'Delete A/B test' }));
  await user.type(dialog.getByRole('textbox'), 'delete');
  await user.click(dialog.getByRole('button', { name: 'Delete' }));
}

function mockAbTest(abTest: AbTest) {
  return mockApi({
    ...FORM_ROUTES,
    [OPTIMIZATIONS_API.abTest]: { body: { abTest } },
    [PATCH_AB_TEST]: { body: { abTest } },
  });
}

describe('Optimizations page', () => {
  it('should list the A/B tests, say what the emulator leaves out, and delete one', async () => {
    // Arrange
    const user = userEvent.setup();
    let abTests = [createAbTest({ executionStatus: 'RUNNING' })];
    const fetchMock = mockApi({
      [OPTIMIZATIONS_API.abTests]: () => ({ body: { abTests } }),
      [`DELETE ${OPTIMIZATIONS_API.abTest}`]: () => {
        abTests = [];
        return { status: 204 };
      },
    });
    renderApp(PAGE);
    const row = await screen.findByRole('row', { name: new RegExp(AB_TEST_NAME) });
    expect(within(row).getByText('Active')).toBeVisible();
    expect(within(row).getByText('Running')).toBeVisible();
    expect(screen.getByText(LIMITATION)).toBeVisible();
    expect(button('Delete')).toBeDisabled();

    // Act
    await user.click(screen.getByRole('radio', { name: `Select ${AB_TEST_NAME}` }));
    await user.click(button('Delete'));
    await confirmDeletion(user);

    // Assert
    expect(await screen.findByText(`A/B test ${AB_TEST_NAME} was deleted.`)).toBeVisible();
    expect(await screen.findByText('No A/B tests available')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', OPTIMIZATIONS_API.abTest)).toHaveLength(1);
  });
});

describe('Create A/B test', () => {
  const CREATE_ROLE = 'POST /api/bedrock-agentcore/service-roles';
  const CREATE_AB_TEST = `POST ${OPTIMIZATIONS_API.abTests}`;
  const ARN_FIELDS = { sharedArn: null, controlArn: null, treatmentArn: null };

  function mockCreation() {
    const abTest = createAbTest();
    return mockApi({
      ...FORM_ROUTES,
      [CREATE_AB_TEST]: { status: 201, body: { abTest } },
      [OPTIMIZATIONS_API.abTest]: { body: { abTest } },
      [CREATE_ROLE]: { status: 201, body: { role: { arn: ROLE_ARN } } },
    });
  }

  const nextStep = (user: UserEvent) => user.click(button('Next'));
  const weight = (row: string) =>
    screen.getByRole('textbox', { name: `${row} Traffic weight (%)` });

  /** A link of the review step. It opens a new tab, which its name says. */
  const reviewLink = (name: string) =>
    screen.getByRole('link', { name: (linkName) => linkName.startsWith(name) });

  /** Opens the wizard on its second step, with the name of the test data. */
  async function openVariants(user: UserEvent, fillDetails?: () => Promise<void>): Promise<void> {
    renderApp(`${PAGE}/ab-tests/create`);
    await screen.findByRole('heading', { level: 1, name: /Define A\/B test details/ });
    await fillDetails?.();
    fireEvent.change(screen.getByRole('textbox', { name: 'A/B test name' }), {
      target: { value: AB_TEST_NAME },
    });
    await nextStep(user);
    await screen.findByRole('heading', { level: 1, name: /Define control and variant/ });
  }

  async function chooseBundle(user: UserEvent, row: string): Promise<void> {
    await choose(user, new RegExp(`^${row} Configuration bundle`), 'lc_bundle');
    await user.click(await screen.findByRole('button', { name: new RegExp(`^${row} Branch`) }));
    await user.click(await screen.findByRole('option', { name: /^mainline/ }));
  }

  it('should suggest a name, and stay on the first step while it has an error', async () => {
    const user = userEvent.setup();
    mockCreation();
    renderApp(`${PAGE}/ab-tests/create`);
    const name = await screen.findByRole('textbox', { name: 'A/B test name' });
    expect((name as HTMLInputElement).value).toMatch(/^exp_[0-9a-f]{12}$/);
    expect(screen.getByRole('checkbox', { name: /^Enable this A\/B test/ })).toBeChecked();
    expect(screen.getByText(LIMITATION)).toBeVisible();

    await user.clear(name);
    await nextStep(user);

    expect(await screen.findByText('Enter a name.')).toBeVisible();
    expect(screen.getByRole('textbox', { name: 'A/B test name' })).toBeVisible();
  });

  it('should compare two versions of a configuration bundle', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreation();
    await openVariants(user);
    expect(screen.getByRole('radio', { name: /^Select from configuration bundles/ })).toBeChecked();
    await nextStep(user);
    expect(await screen.findByText('Choose a gateway.')).toBeVisible();
    expect(screen.getByText('Please select an evaluation configuration.')).toBeVisible();

    // Act
    await choose(user, /^Gateway/, GATEWAY_NAME);
    await chooseBundle(user, 'Control configuration bundle');
    await choose(user, /^Control configuration bundle Version/, OLD_VERSION_ID);
    await chooseBundle(user, 'Variant configuration bundle');
    await user.click(screen.getByRole('button', { name: /^Variant configuration bundle Version/ }));
    const versions = await screen.findAllByRole('option');
    expect(versions).toHaveLength(2);
    expect(versions[0]).toHaveTextContent(
      new RegExp(`${VERSION_ID} \\(latest\\).*2026.* - Shorter`),
    );
    expect(versions[1]).toHaveTextContent(new RegExp(`^${OLD_VERSION_ID}.*2026`));
    expect(versions[1]).not.toHaveTextContent('(latest)');
    await user.click(versions[0]!);
    await choose(user, /^Evaluation configuration/, 'lc_live');
    expect(await screen.findByText('Correctness')).toBeVisible();
    await nextStep(user);
    await screen.findByRole('heading', { level: 1, name: /Review and create/ });
    expect(screen.getByText('Enable')).toBeVisible();
    expect(screen.getByText('80% control, 20% variant')).toBeVisible();
    expect(reviewLink(GATEWAY_NAME)).toHaveAttribute(
      'href',
      `/bedrock-agentcore/gateways/${GATEWAY_ID}`,
    );
    expect(reviewLink(`lc_bundle (mainline - Version ${OLD_VERSION_ID})`)).toBeVisible();
    expect(reviewLink(`lc_bundle (mainline - Version ${VERSION_ID})`)).toHaveAttribute(
      'href',
      `/bedrock-agentcore/gateways/configuration-bundles/${BUNDLE_ID}/versions/${VERSION_ID}`,
    );
    expect(reviewLink('lc_live')).toHaveAttribute('target', '_blank');
    expect(screen.queryByRole('button', { name: /^Edit/ })).not.toBeInTheDocument();
    await user.click(button('Create'));

    // Assert
    expect(await screen.findByText(`A/B test ${AB_TEST_NAME} created.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', OPTIMIZATIONS_API.abTests)).toEqual([
      {
        name: AB_TEST_NAME,
        gatewayId: GATEWAY_ID,
        variants: {
          control: { type: 'BUNDLE', bundleArn: BUNDLE_ARN, versionId: OLD_VERSION_ID },
          treatment: { type: 'BUNDLE', bundleArn: BUNDLE_ARN, versionId: VERSION_ID },
          treatmentPercentage: 20,
        },
        targetPath: null,
        evaluation: { ...ARN_FIELDS, sharedArn: EVALUATION_ARN },
        roleArn: ROLE_ARN,
        isStarted: true,
      },
    ]);
  });

  it('should compare two targets, each with its own evaluation configuration', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreation();
    await openVariants(user);
    await user.click(screen.getByRole('radio', { name: /^Select from gateway targets/ }));
    expect(screen.getAllByText('Choose a gateway first.')).toHaveLength(2);

    // Act
    await choose(user, /^Gateway/, GATEWAY_NAME);
    await choose(user, /^Control target Target/, 'stable');
    await choose(user, /^Variant target Target/, 'next');
    await choose(user, /^Control evaluation configuration/, 'lc_live');
    await choose(user, /^Variant evaluation configuration/, 'lc_other');
    fireEvent.change(screen.getByRole('textbox', { name: /^Target path/ }), {
      target: { value: '/shop' },
    });
    fireEvent.change(weight('Control target'), { target: { value: '65' } });
    expect(weight('Variant target')).toHaveValue('35');
    await nextStep(user);
    await screen.findByRole('heading', { level: 1, name: /Review and create/ });
    expect(screen.getByText('65% control, 35% variant')).toBeVisible();
    expect(screen.getByText('/shop')).toBeVisible();
    expect(reviewLink('next')).toBeVisible();
    expect(reviewLink('lc_other')).toBeVisible();
    await user.click(button('Create'));

    // Assert
    expect(await screen.findByText(`A/B test ${AB_TEST_NAME} created.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', OPTIMIZATIONS_API.abTests)).toEqual([
      {
        name: AB_TEST_NAME,
        gatewayId: GATEWAY_ID,
        variants: {
          control: { type: 'TARGET', targetName: 'stable' },
          treatment: { type: 'TARGET', targetName: 'next' },
          treatmentPercentage: 35,
        },
        targetPath: '/shop',
        evaluation: {
          ...ARN_FIELDS,
          controlArn: EVALUATION_ARN,
          treatmentArn: OTHER_EVALUATION_ARN,
        },
        roleArn: ROLE_ARN,
        isStarted: true,
      },
    ]);
  });

  it('should link an existing role in the review', async () => {
    const user = userEvent.setup();
    mockApi({
      ...FORM_ROUTES,
      '/api/bedrock-agentcore/service-roles': {
        body: {
          roles: [
            { name: 'lc-optimizations', arn: ROLE_ARN, servicePrincipals: [], createdAt: null },
          ],
        },
      },
    });
    await openVariants(user, async () => {
      await user.click(screen.getByRole('radio', { name: 'Use an existing service role' }));
      await choose(user, /Service role/, 'lc-optimizations');
      await user.click(screen.getByRole('checkbox', { name: /^Enable this A\/B test/ }));
    });
    await user.click(screen.getByRole('radio', { name: /^Select from gateway targets/ }));
    await choose(user, /^Gateway/, GATEWAY_NAME);
    await choose(user, /^Control target Target/, 'stable');
    await choose(user, /^Variant target Target/, 'next');
    await choose(user, /^Control evaluation configuration/, 'lc_live');
    await choose(user, /^Variant evaluation configuration/, 'lc_live');

    await nextStep(user);

    await screen.findByRole('heading', { level: 1, name: /Review and create/ });
    expect(screen.getByText('Disable')).toBeVisible();
    expect(reviewLink('lc-optimizations')).toHaveAttribute('href', '/iam/roles/lc-optimizations');
  });

  it('should not offer an evaluation configuration that is disabled', async () => {
    const user = userEvent.setup();
    mockCreation();
    await openVariants(user);

    await user.click(screen.getByRole('button', { name: /^Evaluation configuration/ }));

    const disabled = await screen.findByRole('option', { name: /^lc_paused/ });
    expect(disabled).toHaveAttribute('aria-disabled', 'true');
    expect(disabled).toHaveTextContent('Evaluation configuration is disabled');
  });

  it('should link the chosen target and refuse a weight that leaves the other one nothing', async () => {
    const user = userEvent.setup();
    mockCreation();
    await openVariants(user);
    await user.click(screen.getByRole('radio', { name: /^Select from gateway targets/ }));
    await choose(user, /^Gateway/, GATEWAY_NAME);
    await choose(user, /^Control target Target/, 'stable');
    expect(screen.getByRole('link', { name: /^View control target/ })).toHaveAttribute(
      'href',
      `/bedrock-agentcore/gateways/${GATEWAY_ID}/targets/target0001`,
    );

    fireEvent.change(weight('Control target'), { target: { value: '100' } });
    expect(weight('Variant target')).toHaveValue('20');
    await nextStep(user);

    expect(await screen.findByText(/from 1 to 99/)).toBeVisible();
    expect(screen.getByRole('radio', { name: /^Select from gateway targets/ })).toBeVisible();
  });

  it('should keep the branch and the version when the user comes back from the review', async () => {
    const user = userEvent.setup();
    mockCreation();
    await openVariants(user);
    await choose(user, /^Gateway/, GATEWAY_NAME);
    for (const row of ['Control configuration bundle', 'Variant configuration bundle']) {
      await chooseBundle(user, row);
      await choose(user, new RegExp(`^${row} Version`), VERSION_ID);
    }
    await choose(user, /^Evaluation configuration/, 'lc_live');
    await nextStep(user);

    await user.click(await screen.findByRole('button', { name: 'Previous' }));

    expect(
      await screen.findByRole('button', { name: /^Control configuration bundle Branch.*mainline/ }),
    ).toBeVisible();
    expect(
      screen.getByRole('button', {
        name: new RegExp(`^Control configuration bundle Version.*${VERSION_ID}`),
      }),
    ).toBeVisible();
  });
});

describe('Edit A/B test', () => {
  async function openForm(): Promise<void> {
    renderApp(`${DETAILS_PAGE}/edit`);
    await screen.findByRole('heading', { level: 1, name: `Edit ${AB_TEST_NAME}` });
  }

  it('should send only what the user changed', async () => {
    const user = userEvent.setup();
    const fetchMock = mockAbTest(createAbTest());
    await openForm();
    expect(screen.getByRole('textbox', { name: 'Gateway' })).toBeDisabled();
    await user.clear(screen.getByRole('textbox', { name: /^Target path/ }));
    await user.click(button('Save changes'));
    expect(await screen.findByText(`A/B test ${AB_TEST_NAME} updated.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', OPTIMIZATIONS_API.abTest)).toEqual([
      { targetPath: null, loaded: { targetPath: '/shop' } },
    ]);
  });

  it('should save another setting of a test whose service role was deleted', async () => {
    const user = userEvent.setup();
    const abTest = createAbTest();
    const fetchMock = mockApi({
      ...FORM_ROUTES,
      '/api/bedrock-agentcore/service-roles': { body: { roles: [] } },
      [OPTIMIZATIONS_API.abTest]: { body: { abTest } },
      [PATCH_AB_TEST]: { body: { abTest } },
    });
    await openForm();
    expect(await screen.findByText('lc-optimizations (deleted)')).toBeVisible();
    fireEvent.change(screen.getByRole('textbox', { name: /^Target path/ }), {
      target: { value: '/new' },
    });
    await user.click(button('Save changes'));
    expect(await screen.findByText(`A/B test ${AB_TEST_NAME} updated.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', OPTIMIZATIONS_API.abTest)).toEqual([
      { targetPath: '/new', loaded: { targetPath: '/shop' } },
    ]);
  });

  it('should put the changes on top of what was saved elsewhere, and name what it replaces', async () => {
    // Arrange
    const user = userEvent.setup();
    const { variants } = createAbTest();
    const newer = {
      ...variants,
      control: { type: 'TARGET', targetName: 'next' } as const,
      treatmentPercentage: 40,
    };
    const fetchMock = mockApi({
      ...FORM_ROUTES,
      ...changedElsewhere({
        read: OPTIMIZATIONS_API.abTest,
        save: PATCH_AB_TEST,
        before: { abTest: createAbTest() },
        after: { abTest: createAbTest({ variants: newer }) },
        saved: { status: 200, body: { abTest: createAbTest() } },
      }),
    });
    await openForm();
    fireEvent.change(traffic(), { target: { value: '50' } });

    // Act
    await user.click(button('Save changes'));
    const alert = await screen.findByText('The A/B test changed since you opened this page');
    expect(alert).toBeVisible();
    expect(screen.getByText(/Traffic for the variant: 40%/)).toBeVisible();
    expect(traffic()).toHaveValue('50');
    await user.click(button('Save changes'));

    // Assert
    expect(await screen.findByText(`A/B test ${AB_TEST_NAME} updated.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', OPTIMIZATIONS_API.abTest)).toEqual([
      { variants: { ...variants, treatmentPercentage: 50 }, loaded: { variants } },
      { variants: { ...newer, treatmentPercentage: 50 }, loaded: { variants: newer } },
    ]);
  });

  it('should send the bundle of a variant that has a target too when the traffic changes', async () => {
    // Arrange
    const user = userEvent.setup();
    const variants = { ...createAbTest().variants, control: BOTH };
    const fetchMock = mockAbTest(createAbTest({ variants }));
    await openForm();
    expect(await screen.findByRole('button', { name: /^Control target.*stable/ })).toBeVisible();
    expect(
      await screen.findByRole('button', { name: /^Control configuration bundle.*lc_bundle/ }),
    ).toBeVisible();

    // Act
    fireEvent.change(traffic(), { target: { value: '50' } });
    await user.click(button('Save changes'));

    // Assert
    expect(await screen.findByText(`A/B test ${AB_TEST_NAME} updated.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', OPTIMIZATIONS_API.abTest)).toEqual([
      { variants: { ...variants, treatmentPercentage: 50 }, loaded: { variants } },
    ]);
  });

  it('should offer a target with a bundle only for a variant that is stored so', async () => {
    const user = userEvent.setup();
    const { variants } = createAbTest();
    const fetchMock = mockAbTest(createAbTest({ variants: { ...variants, control: BOTH } }));
    await openForm();
    const typesOf = (variant: string) =>
      within(screen.getByRole('radiogroup', { name: `${variant} type` }));
    expect(typesOf('Variant').getAllByRole('radio')).toHaveLength(2);

    // Another type and back again is no change
    await user.click(typesOf('Control').getByRole('radio', { name: 'Configuration bundle' }));
    await user.click(
      typesOf('Control').getByRole('radio', { name: 'Gateway target and configuration bundle' }),
    );
    await user.click(button('Save changes'));
    expect(await screen.findByRole('heading', { level: 1, name: AB_TEST_NAME })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', OPTIMIZATIONS_API.abTest)).toEqual([]);
  });

  it('should show a stored target and evaluation configuration that were deleted', async () => {
    mockApi({
      ...FORM_ROUTES,
      [`/api/bedrock-agentcore/gateways/${GATEWAY_ID}/targets`]: { body: { targets: [] } },
      '/api/bedrock-agentcore/evaluation-configurations': {
        body: { evaluationConfigurations: [] },
      },
      [OPTIMIZATIONS_API.abTest]: { body: { abTest: createAbTest() } },
    });
    await openForm();
    expect(await screen.findByText('stable (deleted)')).toBeVisible();
    expect(await screen.findByText(`${EVALUATION_ID} (deleted)`)).toBeVisible();
  });
});

describe('A/B test details', () => {
  it('should show the variants and start the test', async () => {
    // Arrange
    const user = userEvent.setup();
    let abTest = createAbTest();
    const fetchMock = mockApi({
      ...FORM_ROUTES,
      [OPTIMIZATIONS_API.abTest]: () => ({ body: { abTest } }),
      [PATCH_AB_TEST]: () => {
        abTest = createAbTest({ executionStatus: 'RUNNING' });
        return { body: { abTest } };
      },
    });
    renderApp(DETAILS_PAGE);
    const table = within(await screen.findByRole('table', { name: 'Variants' }));
    expect(
      table.getByRole('row', { name: `Control Gateway target stable 80% ${EVALUATION_ID}` }),
    ).toBeVisible();
    expect(await table.findByRole('link', { name: 'next' })).toHaveAttribute(
      'href',
      `/bedrock-agentcore/gateways/${GATEWAY_ID}/targets/target0002`,
    );
    expect(screen.getByText(LIMITATION)).toBeVisible();
    expect(button('Pause')).toBeDisabled();
    expect(button('Stop')).toBeDisabled();

    // Act
    await user.click(button('Start'));

    // Assert
    expect(await screen.findByText(`A/B test ${AB_TEST_NAME} started.`)).toBeVisible();
    expect(await screen.findByText('Running')).toBeVisible();
    expect(button('Pause')).toBeEnabled();
    expect(button('Start')).toBeDisabled();
    expect(getRequestBodies(fetchMock, 'PATCH', OPTIMIZATIONS_API.abTest)).toEqual([
      { executionStatus: 'RUNNING', loaded: { executionStatus: 'NOT_STARTED' } },
    ]);
  });

  it('should show the target and the bundle of a variant that has both', async () => {
    const { variants } = createAbTest();
    mockAbTest(createAbTest({ variants: { ...variants, control: BOTH } }));
    renderApp(DETAILS_PAGE);
    const row = within(await screen.findByRole('row', { name: /^Control/ }));
    expect(row.getByText('Gateway target and configuration bundle')).toBeVisible();
    expect(await row.findByRole('link', { name: 'stable' })).toBeVisible();
    expect(row.getByRole('link', { name: `${BUNDLE_ID}, version ${VERSION_ID}` })).toHaveAttribute(
      'href',
      `/bedrock-agentcore/gateways/configuration-bundles/${BUNDLE_ID}/versions/${VERSION_ID}`,
    );
  });

  it('should name everything that was deleted without a link', async () => {
    const { variants } = createAbTest();
    mockApi({
      ...FORM_ROUTES,
      '/api/bedrock-agentcore/gateways': { body: { gateways: [] } },
      [`/api/bedrock-agentcore/gateways/${GATEWAY_ID}/targets`]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'Not found'),
      },
      '/api/bedrock-agentcore/configuration-bundles': { body: { configurationBundles: [] } },
      '/api/bedrock-agentcore/evaluation-configurations': {
        body: { evaluationConfigurations: [] },
      },
      [OPTIMIZATIONS_API.abTest]: {
        body: { abTest: createAbTest({ variants: { ...variants, control: BOTH } }) },
      },
    });
    renderApp(DETAILS_PAGE);
    expect(await screen.findByText(`${GATEWAY_ID} (deleted)`)).toBeVisible();
    expect(await screen.findByText('stable (deleted)')).toBeVisible();
    expect(await screen.findByText(`${BUNDLE_ID}, version ${VERSION_ID} (deleted)`)).toBeVisible();
    expect(await screen.findAllByText(`${EVALUATION_ID} (deleted)`)).toHaveLength(2);
    const table = within(screen.getByRole('table', { name: 'Variants' }));
    expect(table.queryAllByRole('link')).toEqual([]);
  });

  it('should say in plain words that the test was deleted before it could be paused', async () => {
    const user = userEvent.setup();
    let isDeleted = false;
    const notFound = { status: 404, body: errorBody('ResourceNotFoundException', 'Not found') };
    mockApi({
      ...FORM_ROUTES,
      [OPTIMIZATIONS_API.abTest]: () =>
        isDeleted ? notFound : { body: { abTest: createAbTest({ executionStatus: 'RUNNING' }) } },
      [PATCH_AB_TEST]: () => {
        isDeleted = true;
        return notFound;
      },
    });
    renderApp(DETAILS_PAGE);
    await user.click(await screen.findByRole('button', { name: 'Pause' }));
    expect(await screen.findByText(/It was deleted since you opened this page/)).toBeVisible();
    expect(await screen.findByText('A/B test not found')).toBeVisible();
  });

  it('should offer no change while the service works on the last one', async () => {
    mockAbTest(createAbTest({ status: 'UPDATING' }));
    renderApp(DETAILS_PAGE);
    await screen.findByText('Updating');
    for (const name of [/^Start/, /^Edit/, /^Delete/]) {
      expect(screen.getByRole('button', { name })).toHaveAttribute('aria-disabled', 'true');
    }
  });

  it('should delete the test and go back to the list', async () => {
    const user = userEvent.setup();
    mockApi({
      ...FORM_ROUTES,
      [OPTIMIZATIONS_API.abTests]: { body: { abTests: [] } },
      [OPTIMIZATIONS_API.abTest]: { body: { abTest: createAbTest() } },
      [`DELETE ${OPTIMIZATIONS_API.abTest}`]: { status: 204 },
    });
    renderApp(DETAILS_PAGE);
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await confirmDeletion(user);
    expect(await screen.findByText(`A/B test ${AB_TEST_NAME} was deleted.`)).toBeVisible();
    expect(await screen.findByRole('heading', { level: 1, name: 'Optimizations' })).toBeVisible();
  });
});
