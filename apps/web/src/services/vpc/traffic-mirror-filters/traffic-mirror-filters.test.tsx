import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  lateRoute,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import {
  FILTER_ID,
  FILTERS_API,
  mirrorFilter,
} from '../traffic-mirror-sessions/traffic-mirror-test-data';
import type { MirrorRule } from './filters-api';

const FILTER_API = `${FILTERS_API}/${FILTER_ID}`;
const LIST_PATH = '/vpc/traffic-mirror-filters';
const DETAILS_PATH = `${LIST_PATH}/${FILTER_ID}`;
const RULE_ID = 'tmfr-0aaa';
const ALL_TRAFFIC = {
  ruleNumber: 100,
  ruleAction: 'accept',
  protocol: null,
  sourcePortRange: null,
  destinationPortRange: null,
  sourceCidrBlock: '0.0.0.0/0',
  destinationCidrBlock: '0.0.0.0/0',
  description: null,
};
const HTTPS: MirrorRule = {
  ...ALL_TRAFFIC,
  ruleId: RULE_ID,
  protocol: 6,
  destinationPortRange: { from: 443, to: 443 },
  description: 'web',
};

type User = ReturnType<typeof userEvent.setup>;

async function openRuleAction(user: User, action: string) {
  await user.click(await screen.findByRole('radio', { name: 'Select rule 100' }));
  await user.click(screen.getByRole('button', { name: 'Actions for inbound rules' }));
  await user.click(screen.getByRole('menuitem', { name: action }));
  return within(await screen.findByRole('dialog'));
}

describe('Traffic mirror filters list', () => {
  it('should count the rules and change the network services', async () => {
    // Arrange
    const user = userEvent.setup();
    let filter = mirrorFilter({ inboundRules: [HTTPS] });
    const fetchMock = mockApi({
      [FILTERS_API]: () => ({ body: { trafficMirrorFilters: [filter] } }),
      [`PATCH ${FILTER_API}`]: () => {
        filter = { ...filter, mirrorsAmazonDns: true };
        return { status: 204 };
      },
    });
    renderApp(LIST_PATH);
    expect(await screen.findByRole('cell', { name: '1' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '0' })).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('radio', { name: `Select ${FILTER_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Modify network services' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('checkbox', { name: /^amazon-dns/ }));
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText(`The network services of ${FILTER_ID} were modified.`),
    ).toBeInTheDocument();
    expect(await screen.findByRole('cell', { name: 'amazon-dns' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', FILTER_API)).toEqual([{ mirrorsAmazonDns: true }]);
  });
});

describe('Create traffic mirror filter', () => {
  it('should send the rules of both directions once they are valid', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`POST ${FILTERS_API}`]: { status: 201, body: { trafficMirrorFilter: mirrorFilter() } },
      [FILTER_API]: { body: { trafficMirrorFilter: mirrorFilter() } },
    });
    renderApp(`${LIST_PATH}/create`);
    const createButton = await screen.findByRole('button', {
      name: 'Create traffic mirror filter',
    });

    // Act
    await user.click(screen.getByRole('checkbox', { name: /^amazon-dns/ }));
    await user.click(screen.getByRole('button', { name: 'Add inbound rule' }));
    await user.click(screen.getByRole('button', { name: 'Add inbound rule' }));
    await user.click(screen.getByRole('button', { name: 'Add outbound rule' }));
    const secondRule = within(screen.getByRole('group', { name: 'Inbound rule 2' }));
    const number = secondRule.getByRole('textbox', { name: 'Number' });
    expect(number).toHaveValue('200');
    await user.clear(number);
    await user.type(number, '100');
    await user.click(createButton);
    expect(await screen.findAllByText('Another rule uses this number.')).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Remove inbound rule 2' }));
    await user.click(createButton);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: FILTER_ID })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', FILTERS_API)).toEqual([
      {
        mirrorsAmazonDns: true,
        inboundRules: [ALL_TRAFFIC],
        outboundRules: [ALL_TRAFFIC],
        tags: [],
      },
    ]);
  });
});

describe('Traffic mirror filter rules', () => {
  const withRule = mirrorFilter({ inboundRules: [HTTPS] });

  it('should add an outbound rule with ports', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [FILTER_API]: { body: { trafficMirrorFilter: withRule } },
      [`POST ${FILTER_API}/rules`]: { status: 201, body: { rule: HTTPS } },
    });
    renderApp(`${DETAILS_PATH}?tab=outbound-rules`);

    // Act
    const [addButton] = await screen.findAllByRole('button', { name: 'Add outbound rule' });
    if (addButton) await user.click(addButton);
    const dialog = within(await screen.findByRole('dialog', { name: 'Add outbound rule' }));
    expect(dialog.getByRole('textbox', { name: /^Source port range/ })).toBeDisabled();
    await user.click(dialog.getByRole('button', { name: /^Protocol/ }));
    await user.click(await dialog.findByRole('option', { name: 'UDP (17)' }));
    await user.type(dialog.getByRole('textbox', { name: /^Source port range/ }), '1024-2048');
    await user.click(dialog.getByRole('button', { name: 'Add outbound rule' }));

    // Assert
    expect(await screen.findByText('Rule 100 was added.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${FILTER_API}/rules`)).toEqual([
      {
        direction: 'egress',
        rule: { ...ALL_TRAFFIC, protocol: 17, sourcePortRange: { from: 1024, to: 2048 } },
      },
    ]);
  });

  it('should keep the dialog and its input open with the error when the rule is refused', async () => {
    // Arrange
    const user = userEvent.setup();
    let isRefused = true;
    const fetchMock = mockApi({
      [FILTER_API]: { body: { trafficMirrorFilter: withRule } },
      [`POST ${FILTER_API}/rules`]: () =>
        isRefused
          ? { status: 409, body: errorBody('RuleAlreadyExists', 'Another rule has this number.') }
          : { status: 201, body: { rule: HTTPS } },
    });
    renderApp(`${DETAILS_PATH}?tab=outbound-rules`);
    const [addButton] = await screen.findAllByRole('button', { name: 'Add outbound rule' });
    if (addButton) await user.click(addButton);
    const dialog = within(await screen.findByRole('dialog', { name: 'Add outbound rule' }));
    await user.type(dialog.getByRole('textbox', { name: /^Description/ }), 'Web traffic');
    const loads = () => getRequestBodies(fetchMock, 'GET', FILTER_API).length;
    const loadsBefore = loads();

    // Act
    await user.click(dialog.getByRole('button', { name: 'Add outbound rule' }));

    // Assert
    expect(await dialog.findByText('Another rule has this number.')).toBeInTheDocument();
    expect(dialog.getByRole('textbox', { name: /^Description/ })).toHaveValue('Web traffic');
    await waitFor(() => expect(loads()).toBeGreaterThan(loadsBefore));

    // The next try sends the same input and closes the dialog
    isRefused = false;
    await user.click(dialog.getByRole('button', { name: 'Add outbound rule' }));
    expect(await screen.findByText('Rule 100 was added.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByText('Another rule has this number.')).not.toBeInTheDocument();
  });

  it('should show a rule and change it to all protocols', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [FILTER_API]: { body: { trafficMirrorFilter: withRule } },
      [`PATCH ${FILTER_API}/rules/${RULE_ID}`]: { status: 204 },
    });
    renderApp(DETAILS_PATH);
    expect(await screen.findByRole('cell', { name: 'TCP (6)' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '443' })).toBeInTheDocument();

    // Act
    const dialog = await openRuleAction(user, 'Modify rule');
    await user.click(dialog.getByRole('button', { name: /^Protocol/ }));
    await user.click(await dialog.findByRole('option', { name: 'All protocols' }));
    await user.clear(dialog.getByRole('textbox', { name: /^Description/ }));
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Rule 100 was modified.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', `${FILTER_API}/rules/${RULE_ID}`)).toEqual([
      { protocol: null, destinationPortRange: null, description: null },
    ]);
  });

  it('should delete a rule and keep the message', async () => {
    // Arrange
    const user = userEvent.setup();
    let filter = withRule;
    mockApi({
      [FILTER_API]: () => ({ body: { trafficMirrorFilter: filter } }),
      [`DELETE ${FILTER_API}/rules/${RULE_ID}`]: () => {
        filter = mirrorFilter();
        return { status: 204 };
      },
      '/api/services': lateRoute({ body: { services: [] } }),
    });
    renderApp(DETAILS_PATH);

    // Act
    const dialog = await openRuleAction(user, 'Delete rule');
    await user.click(dialog.getByRole('button', { name: 'Delete rule' }));

    // Assert
    expect(await screen.findByText('Rule 100 was deleted.')).toBeInTheDocument();
    expect(await screen.findByText('No inbound rules')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
