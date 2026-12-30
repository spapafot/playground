import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { wafPaths } from '../waf-paths';
import type { IpSet, RegexPatternSet, WafKey } from '../waf-types';

const ipSetKey: WafKey = {
  scope: 'REGIONAL',
  name: 'office',
  id: '11111111-2222-3333-4444-555555555555',
};
const ipSet: IpSet = {
  ...ipSetKey,
  arn: `arn:aws:wafv2:us-east-1:000000000000:regional/ipset/office/${ipSetKey.id}`,
  description: 'Our offices',
  addressVersion: 'IPV4',
  addresses: ['192.0.2.0/24', '198.51.100.7/32'],
  lockToken: 'token-1',
};
const IP_SET_ROUTE = `/api/waf/ip-sets/regional/office/${ipSetKey.id}`;
const stored = { description: ipSet.description, addresses: ipSet.addresses };

const patternKey: WafKey = { ...ipSetKey, name: 'admin-paths' };
const patternSet: RegexPatternSet = {
  ...patternKey,
  arn: `arn:aws:wafv2:us-east-1:000000000000:regional/regexpatternset/admin-paths/${patternKey.id}`,
  description: null,
  patterns: ['^/admin '],
  lockToken: 'token-1',
};
const PATTERN_ROUTE = `/api/waf/regex-pattern-sets/regional/admin-paths/${patternKey.id}`;

describe('the IP set list', () => {
  it('should delete the chosen set and say why the API refuses it', async () => {
    const user = userEvent.setup();
    mockApi({
      'GET /api/waf/ip-sets': { body: { ipSets: [ipSet] } },
      [`DELETE ${IP_SET_ROUTE}`]: {
        status: 409,
        body: errorBody('WAFAssociatedItemException', 'The set is used by a rule'),
      },
    });
    renderApp(wafPaths.ipSets);

    await user.click(await screen.findByRole('radio', { name: 'Select office' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete office' });
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await within(dialog).findByText(/The set is used by a rule/)).toBeInTheDocument();
  });

  it('should open the edit page of the chosen set', async () => {
    const user = userEvent.setup();
    mockApi({
      'GET /api/waf/ip-sets': { body: { ipSets: [ipSet] } },
      [`GET ${IP_SET_ROUTE}`]: { body: { ipSet } },
    });
    renderApp(wafPaths.ipSets);

    await user.click(await screen.findByRole('radio', { name: 'Select office' }));
    await user.click(screen.getByRole('button', { name: 'Edit' }));

    expect(await screen.findByRole('heading', { name: 'Edit office' })).toBeInTheDocument();
  });
});

describe('creating a set', () => {
  it('should check the addresses of a text and send each one once', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      'POST /api/waf/ip-sets': { status: 201, body: { ipSet } },
      [`GET ${IP_SET_ROUTE}`]: { body: { ipSet } },
    });
    renderApp(wafPaths.createIpSet);

    await user.type(await screen.findByRole('textbox', { name: 'IP set name' }), 'office');
    await user.click(screen.getByRole('button', { name: 'Bulk' }));
    const addresses = screen.getByRole('textbox', { name: 'IP addresses' });
    fireEvent.change(addresses, { target: { value: '192.0.2.0/24\n192.0.2.1' } });
    await user.click(screen.getByRole('button', { name: 'Create IP set' }));
    expect(await screen.findByText(/Not valid: 192\.0\.2\.1/)).toBeInTheDocument();
    fireEvent.change(addresses, { target: { value: '192.0.2.0/24\n\n 192.0.2.0/24\n' } });
    await user.click(screen.getByRole('button', { name: 'Create IP set' }));

    expect(await screen.findByText('The IP set office was created.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', '/api/waf/ip-sets')).toEqual([
      {
        name: 'office',
        scope: 'REGIONAL',
        addressVersion: 'IPV4',
        description: null,
        addresses: ['192.0.2.0/24'],
      },
    ]);
  });

  it('should keep the spaces of a regular expression', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      'POST /api/waf/regex-pattern-sets': { status: 201, body: { regexPatternSet: patternSet } },
      [`GET ${PATTERN_ROUTE}`]: { body: { regexPatternSet: patternSet } },
    });
    renderApp(wafPaths.createRegexPatternSet);

    await user.type(
      await screen.findByRole('textbox', { name: 'Regex pattern set name' }),
      'admin-paths',
    );
    await user.click(screen.getByRole('radio', { name: 'CloudFront (Global)' }));
    await user.click(screen.getByRole('button', { name: 'Add pattern' }));
    await user.type(screen.getByRole('textbox', { name: 'Regular expression 1' }), '^/admin ');
    await user.click(screen.getByRole('button', { name: 'Create regex pattern set' }));

    await screen.findByText('The regex pattern set admin-paths was created.');
    expect(getRequestBodies(fetchMock, 'POST', '/api/waf/regex-pattern-sets')).toEqual([
      { name: 'admin-paths', scope: 'CLOUDFRONT', description: null, patterns: ['^/admin '] },
    ]);
  });
});

describe('the page of an IP set', () => {
  const routes = {
    [`GET ${IP_SET_ROUTE}`]: { body: { ipSet } },
    [`PATCH ${IP_SET_ROUTE}`]: { status: 204 },
  };

  it('should add one address and send what the page was showing', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi(routes);
    renderApp(wafPaths.ipSet(ipSetKey));

    await user.click(await screen.findByRole('button', { name: 'Add address' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add IP address' });
    await user.type(within(dialog).getByRole('textbox'), '203.0.113.9/32');
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));

    await screen.findByText('203.0.113.9/32 was added to office.');
    expect(getRequestBodies(fetchMock, 'PATCH', IP_SET_ROUTE)).toEqual([
      { ...stored, addresses: [...stored.addresses, '203.0.113.9/32'], loaded: stored },
    ]);
  });

  it('should delete the chosen address after a question', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi(routes);
    renderApp(wafPaths.ipSet(ipSetKey));

    await user.click(await screen.findByRole('radio', { name: 'Select 192.0.2.0/24' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete IP address' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    await screen.findByText('192.0.2.0/24 was deleted from office.');
    expect(getRequestBodies(fetchMock, 'PATCH', IP_SET_ROUTE)).toEqual([
      { ...stored, addresses: ['198.51.100.7/32'], loaded: stored },
    ]);
  });
});

describe('editing a set', () => {
  it('should save new addresses next to a stored description that the form would refuse', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`GET ${IP_SET_ROUTE}`]: { body: { ipSet: { ...ipSet, description: 'A?' } } },
      [`PATCH ${IP_SET_ROUTE}`]: { status: 204 },
    });
    renderApp(wafPaths.editIpSet(ipSetKey));

    await user.click(await screen.findByRole('button', { name: 'Remove IP address 1' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await screen.findByText('The IP set office was saved.');
    expect(getRequestBodies(fetchMock, 'PATCH', IP_SET_ROUTE)).toMatchObject([
      { description: 'A?', addresses: ['198.51.100.7/32'] },
    ]);
  });

  it('should keep what was added elsewhere when the save is repeated', async () => {
    const user = userEvent.setup();
    const changed = {
      description: 'All offices',
      addresses: [...ipSet.addresses, '203.0.113.1/32'],
    };
    let isChanged = false;
    const fetchMock = mockApi({
      [`GET ${IP_SET_ROUTE}`]: () => ({
        body: { ipSet: isChanged ? { ...ipSet, ...changed } : ipSet },
      }),
      [`PATCH ${IP_SET_ROUTE}`]: () => {
        if (isChanged) return { status: 204 };
        isChanged = true;
        return { status: 409, body: errorBody('ChangedSinceOpened', 'It changed') };
      },
    });
    renderApp(wafPaths.editIpSet(ipSetKey));

    const description = await screen.findByRole('textbox', { name: /Description/ });
    fireEvent.change(description, { target: { value: 'Office network' } });
    await user.click(screen.getByRole('button', { name: 'Remove IP address 1' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/Description: All offices/)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'IP address 2' })).toHaveValue('203.0.113.1/32');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await screen.findByText('The IP set office was saved.');
    expect(getRequestBodies(fetchMock, 'PATCH', IP_SET_ROUTE)).toEqual([
      { description: 'Office network', addresses: ['198.51.100.7/32'], loaded: stored },
      {
        description: 'Office network',
        addresses: ['198.51.100.7/32', '203.0.113.1/32'],
        loaded: changed,
      },
    ]);
  });

  it('should leave a stored pattern as it is when only the description changes', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`GET ${PATTERN_ROUTE}`]: { body: { regexPatternSet: patternSet } },
      [`PATCH ${PATTERN_ROUTE}`]: { status: 204 },
    });
    renderApp(wafPaths.editRegexPatternSet(patternKey));

    const description = await screen.findByRole('textbox', { name: /Description/ });
    fireEvent.change(description, { target: { value: 'Paths of the admin' } });
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PATCH', PATTERN_ROUTE)).toEqual([
        {
          description: 'Paths of the admin',
          patterns: ['^/admin '],
          loaded: { description: null, patterns: ['^/admin '] },
        },
      ]),
    );
  });
});
