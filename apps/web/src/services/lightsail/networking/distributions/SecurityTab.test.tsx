import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { catalogRoutes } from '../../lightsail-test-data';
import { DISTRIBUTION_NAME, distributionApi, testDistribution } from '../networking-test-data';
import type { DistributionSummary, WafRuleGroup } from '../networking-types';

const PAGE = `/lightsail/networking/distributions/${DISTRIBUTION_NAME}?tab=security`;
const WAF_API = distributionApi(DISTRIBUTION_NAME, '/waf');
const COMMON = 'AWSManagedRulesCommonRuleSet';
const LOGIN = 'AWSManagedRulesATPRuleSet';
const ruleGroupApi = (name: string) => `${WAF_API}/rule-groups/${name}`;

const commonGroup: WafRuleGroup = {
  name: COMMON,
  atpConfig: null,
  acfpConfig: null,
  botControlConfig: null,
};
const loginSettings = {
  loginPath: '/login',
  payloadType: 'FORM_ENCODED',
  usernameField: 'user',
  passwordField: 'secret',
};

function loginGroup(loginPath = '/login'): WafRuleGroup {
  return {
    ...commonGroup,
    name: LOGIN,
    atpConfig: { ...loginSettings, loginPath, responseInspection: null },
  };
}

function wafDistribution(
  ruleGroups: WafRuleGroup[],
  overrides: Partial<DistributionSummary> = {},
): DistributionSummary {
  return testDistribution({
    bundleId: 'large_1_0',
    waf: { isEnabled: true, ruleGroups },
    ...overrides,
  });
}

function mockPage(distribution: DistributionSummary, extra: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    ...catalogRoutes,
    [distributionApi()]: { body: { distribution } },
    ...extra,
  });
}

describe('SecurityTab', () => {
  it('should not enable WAF with the smallest plan', async () => {
    // Arrange
    mockPage(testDistribution({ bundleId: 'small_1_0' }));

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByRole('button', { name: /^Enable WAF/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should enable WAF', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPage(testDistribution({ bundleId: 'medium_1_0' }), {
      [`PUT ${WAF_API}`]: { status: 204 },
    });
    renderApp(PAGE);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Enable WAF' }));

    // Assert
    expect(await screen.findByText(/^Enabled WAF for/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', WAF_API)).toEqual([{ isEnabled: true }]);
  });

  it('should say that disabling WAF deletes the settings', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPage(wafDistribution([loginGroup()]), {
      [`PUT ${WAF_API}`]: { status: 204 },
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('button', { name: 'Disable WAF' }));
    const dialog = await screen.findByRole('dialog');

    // Act
    const warning = within(dialog).getByText(/their settings are deleted/);
    await user.click(within(dialog).getByRole('button', { name: 'Disable WAF' }));

    // Assert
    expect(warning).toBeDefined();
    expect(await screen.findByText(/^Disabled WAF for/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', WAF_API)).toEqual([{ isEnabled: false }]);
  });

  it('should turn a rule group without settings on and off at once', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPage(wafDistribution([commonGroup]), {
      [`PUT ${ruleGroupApi('AWSManagedRulesSQLiRuleSet')}`]: { status: 204 },
      [`DELETE ${ruleGroupApi(COMMON)}`]: { status: 204 },
    });
    renderApp(PAGE);

    // Act
    await user.click(await screen.findByRole('checkbox', { name: 'SQL database' }));
    await screen.findByText(/^Turned on SQL database/);
    await user.click(screen.getByRole('checkbox', { name: 'Core rule set' }));

    // Assert
    expect(await screen.findByText(/^Turned off Core rule set/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', ruleGroupApi('AWSManagedRulesSQLiRuleSet'))).toEqual([
      {},
    ]);
    expect(getRequestBodies(fetchMock, 'DELETE', ruleGroupApi(COMMON))).toHaveLength(1);
  });

  it('should keep the rule groups of the largest plan off with the medium plan', async () => {
    // Arrange
    mockPage(wafDistribution([], { bundleId: 'medium_1_0' }));

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByRole('checkbox', { name: 'SQL database' })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: 'Core rule set' })).toBeEnabled();
  });

  it('should turn off together the rule groups that the plan does not include', async () => {
    // Arrange
    const user = userEvent.setup();
    const turnOffApi = `${WAF_API}/rule-groups/turn-off`;
    const fetchMock = mockPage(
      wafDistribution([commonGroup, loginGroup()], { bundleId: 'medium_1_0' }),
      { [`POST ${turnOffApi}`]: { status: 204 } },
    );
    renderApp(PAGE);
    const coreRules = await screen.findByRole('checkbox', { name: 'Core rule set' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Turn off these rule groups' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Account takeover prevention');
    await user.click(within(dialog).getByRole('button', { name: 'Turn off' }));

    // Assert
    expect(
      await screen.findByText(`Turned off Account takeover prevention for ${DISTRIBUTION_NAME}.`),
    ).toBeInTheDocument();
    expect(coreRules).toBeDisabled();
    expect(getRequestBodies(fetchMock, 'POST', turnOffApi)).toEqual([{ ruleGroups: [LOGIN] }]);
  });

  it('should lead from a tab with refused changes to what the plan does not include', async () => {
    // Arrange
    const user = userEvent.setup();
    mockPage(wafDistribution([loginGroup()], { bundleId: 'medium_1_0' }), {
      '/api/lightsail/distribution-bundles': { body: { bundles: [] } },
    });
    renderApp(PAGE.replace('security', 'general'));
    const header = await screen.findByText('More of WAF is on than the plan includes');

    // Act
    await user.click(screen.getByRole('link', { name: 'Security tab' }));

    // Assert
    expect(await screen.findByText(/need the largest plan: Account takeover/)).toBeVisible();
    expect(header).not.toBeInTheDocument();
  });

  it('should ask to disable WAF when the plan does not include it', async () => {
    // Arrange
    mockPage(wafDistribution([commonGroup], { bundleId: 'small_1_0' }));

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByText(/until you disable WAF/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Disable WAF' })).toBeEnabled();
    expect(screen.getByRole('checkbox', { name: 'Core rule set' })).toBeDisabled();
  });

  it('should ask for the settings before it turns on account takeover prevention', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPage(wafDistribution([commonGroup]), {
      [`PUT ${ruleGroupApi(LOGIN)}`]: { status: 204 },
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('checkbox', { name: 'Account takeover prevention' }));
    const dialog = await screen.findByRole('dialog');
    const typeInto = (name: string, text: string) =>
      user.type(within(dialog).getByRole('textbox', { name }), text);

    // Act
    await typeInto('Login path', '/login');
    await typeInto('Username field', 'user');
    await typeInto('Password field', '/secret');
    await user.click(within(dialog).getByRole('button', { name: 'Turn on' }));
    const jsonError = within(dialog).getByText(/^Start the field of a JSON payload with/);
    await typeInto('Username field', '{Home}/');
    await user.click(within(dialog).getByRole('checkbox', { name: /^Inspect the responses/ }));
    await typeInto('Success codes', '200, 302');
    await typeInto('Failure codes', '302');
    const bothError = within(dialog).getByText('A status code means success or failure, not both.');
    await typeInto('Failure codes', '{Backspace}{Backspace}{Backspace}401');
    await user.click(within(dialog).getByRole('button', { name: 'Turn on' }));

    // Assert
    expect(await screen.findByText(/^Turned on Account takeover prevention/)).toBeInTheDocument();
    expect(jsonError).not.toBeInTheDocument();
    expect(bothError).not.toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', ruleGroupApi(LOGIN))).toEqual([
      {
        atpConfig: {
          loginPath: '/login',
          payloadType: 'JSON',
          usernameField: '/user',
          passwordField: '/secret',
          responseInspection: { successCodes: [200, 302], failureCodes: [401] },
        },
        loaded: null,
      },
    ]);
  });

  it.each([
    ['changed', [loginGroup('/sign-in')], /login path \/sign-in/, loginGroup('/sign-in')],
    ['turned off', [], /It was turned off, and saving again turns it on\./, null],
  ])(
    'should save settings that were %s elsewhere on the second try',
    async (_label, after, text, loadedAgain) => {
      // Arrange
      const user = userEvent.setup();
      const before = wafDistribution([loginGroup()]);
      const fetchMock = mockPage(
        before,
        changedElsewhere({
          read: distributionApi(),
          save: `PUT ${ruleGroupApi(LOGIN)}`,
          before: { distribution: before },
          after: { distribution: wafDistribution(after) },
        }),
      );
      renderApp(PAGE);
      await user.click(
        await screen.findByRole('button', { name: 'Edit Account takeover prevention' }),
      );
      const dialog = await screen.findByRole('dialog');
      await user.type(within(dialog).getByRole('textbox', { name: 'Password field' }), '2');

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      await within(dialog).findByText(text);
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      // Assert
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      const atpConfig = { ...loginSettings, passwordField: 'secret2' };
      expect(getRequestBodies(fetchMock, 'PUT', ruleGroupApi(LOGIN))).toEqual([
        { atpConfig, loaded: loginGroup() },
        { atpConfig, loaded: loadedAgain },
      ]);
    },
  );

  it('should not save a rule group again after WAF was disabled elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const before = wafDistribution([loginGroup()]);
    const fetchMock = mockPage(
      before,
      changedElsewhere({
        read: distributionApi(),
        save: `PUT ${ruleGroupApi(LOGIN)}`,
        before: { distribution: before },
        after: {
          distribution: wafDistribution([], { waf: { isEnabled: false, ruleGroups: [] } }),
        },
      }),
    );
    renderApp(PAGE);
    await user.click(
      await screen.findByRole('button', { name: 'Edit Account takeover prevention' }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox', { name: 'Password field' }), '2');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(await within(dialog).findByText(/WAF was disabled for the distribution/)).toBeVisible();
    expect(within(dialog).getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(getRequestBodies(fetchMock, 'PUT', ruleGroupApi(LOGIN))).toHaveLength(1);
  });

  it('should change one setting next to a stored one that the form would refuse', async () => {
    // Arrange
    const user = userEvent.setup();
    const stored: WafRuleGroup = {
      ...loginGroup(),
      atpConfig: {
        loginPath: '/login',
        payloadType: null,
        usernameField: null,
        passwordField: null,
        responseInspection: null,
      },
    };
    const fetchMock = mockPage(wafDistribution([stored]), {
      [`PUT ${ruleGroupApi(LOGIN)}`]: { status: 204 },
    });
    renderApp(PAGE);
    await user.click(
      await screen.findByRole('button', { name: 'Edit Account takeover prevention' }),
    );
    const dialog = await screen.findByRole('dialog');

    // Act
    await user.type(within(dialog).getByRole('textbox', { name: 'Login path' }), '-2');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(/^Saved the settings of/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', ruleGroupApi(LOGIN))).toEqual([
      { atpConfig: { loginPath: '/login-2' }, loaded: stored },
    ]);
  });

  it('should ask before it turns off a rule group with settings', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPage(wafDistribution([loginGroup()]), {
      [`DELETE ${ruleGroupApi(LOGIN)}`]: { status: 204 },
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('checkbox', { name: 'Account takeover prevention' }));
    const sentBefore = getRequestBodies(fetchMock, 'DELETE', ruleGroupApi(LOGIN)).length;

    // Act
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Turn off' }),
    );

    // Assert
    expect(sentBefore).toBe(0);
    expect(await screen.findByText(/^Turned off Account takeover prevention/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', ruleGroupApi(LOGIN))).toHaveLength(1);
  });
});
