import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { wafPaths } from '../waf-paths';
import {
  headerRule,
  rateRule,
  WEB_ACL_ROUTE,
  webAclDetail,
  webAclKey,
  webAclRoutes,
} from '../waf-test-data';
import type { RuleJson } from '../waf-types';

const ORDER_ROUTE = `${WEB_ACL_ROUTE}/rule-order`;
const addedRule: RuleJson = { ...headerRule, Name: 'added', Priority: 20 };

const routes = {
  ...webAclRoutes,
  [`${WEB_ACL_ROUTE}/rule-capacities`]: {
    body: { capacities: { 'block-coffee': 2, 'per-client': 3 } },
  },
};

async function moveFirstRuleDown(user: UserEvent): Promise<void> {
  await user.click(await screen.findByRole('button', { name: 'Edit rule order' }));
  const [handle] = await screen.findAllByRole('button', { name: /Drag handle/ });
  handle?.focus();
  await user.keyboard('{Enter}{ArrowDown}{Enter}');
}

function shownNames(): (string | undefined)[] {
  const list = screen.getByRole('list', { name: 'Rules' });
  return within(list)
    .getAllByRole('listitem')
    .map(({ textContent }) => /block-coffee|per-client|added/.exec(textContent)?.[0]);
}

describe('the rules of a web ACL', () => {
  it('should show them in their order with their capacity and the Count mode', async () => {
    mockApi(routes);

    renderApp(wafPaths.webAcl(webAclKey, 'rules'));

    expect(await screen.findByRole('link', { name: 'block-coffee' })).toBeInTheDocument();
    expect(await screen.findByText('3 WCU')).toBeInTheDocument();
    expect(screen.getAllByText('Running in Count mode')).toHaveLength(1);
  });

  it('should send the new order and the one that the panel showed', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...routes, [`PUT ${ORDER_ROUTE}`]: { status: 204 } });
    renderApp(wafPaths.webAcl(webAclKey, 'rules'));

    await moveFirstRuleDown(user);
    await user.click(screen.getByRole('button', { name: 'Save rule order' }));

    expect(await screen.findByText('The order of the rules was saved.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', ORDER_ROUTE)).toEqual([
      { names: ['per-client', 'block-coffee'], loaded: ['block-coffee', 'per-client'] },
    ]);
  });

  it('should keep the chosen order when somebody else added a rule meanwhile', async () => {
    const user = userEvent.setup();
    let isChanged = false;
    const fetchMock = mockApi({
      ...routes,
      [`GET ${WEB_ACL_ROUTE}`]: () => ({
        body: {
          webAcl: {
            ...webAclDetail,
            document: {
              ...webAclDetail.document,
              Rules: isChanged ? [headerRule, rateRule, addedRule] : [headerRule, rateRule],
            },
          },
        },
      }),
      [`PUT ${ORDER_ROUTE}`]: () => {
        if (isChanged) return { status: 204 };
        isChanged = true;
        return { status: 409, body: errorBody('ChangedSinceOpened', 'It changed') };
      },
    });
    renderApp(wafPaths.webAcl(webAclKey, 'rules'));

    await moveFirstRuleDown(user);
    await user.click(screen.getByRole('button', { name: 'Save rule order' }));
    expect(await screen.findByText(/Rules that were added meanwhile/)).toBeInTheDocument();
    await waitFor(() => expect(shownNames()).toEqual(['per-client', 'block-coffee', 'added']));
    await user.click(screen.getByRole('button', { name: 'Save rule order' }));

    await screen.findByText('The order of the rules was saved.');
    expect(getRequestBodies(fetchMock, 'PUT', ORDER_ROUTE)[1]).toEqual({
      names: ['per-client', 'block-coffee', 'added'],
      loaded: ['block-coffee', 'per-client', 'added'],
    });
  });

  it('should ask before Cancel drops a changed order', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi(routes);
    renderApp(wafPaths.webAcl(webAclKey, 'rules'));
    await moveFirstRuleDown(user);

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    const dialog = await screen.findByRole('dialog', { name: 'Leave page' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(shownNames()).toEqual(['per-client', 'block-coffee']);

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await user.click(await screen.findByRole('button', { name: 'Leave' }));

    expect(await screen.findByRole('button', { name: 'Edit rule order' })).toBeInTheDocument();
    expect(shownNames()).toEqual(['block-coffee', 'per-client']);
    expect(getRequestBodies(fetchMock, 'PUT', ORDER_ROUTE)).toEqual([]);
  });

  it('should drop an order that is still the same without a question', async () => {
    const user = userEvent.setup();
    mockApi(routes);
    renderApp(wafPaths.webAcl(webAclKey, 'rules'));
    await user.click(await screen.findByRole('button', { name: 'Edit rule order' }));

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.getByRole('button', { name: 'Edit rule order' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Leave page' })).not.toBeInTheDocument();
  });

  it('should say when the capacities cannot be loaded, and show the rules anyway', async () => {
    const user = userEvent.setup();
    let isBroken = true;
    mockApi({
      ...routes,
      [`${WEB_ACL_ROUTE}/rule-capacities`]: () =>
        isBroken
          ? { status: 500, body: errorBody('InternalError', 'It broke') }
          : { body: { capacities: { 'block-coffee': 2 } } },
    });
    renderApp(wafPaths.webAcl(webAclKey, 'rules'));
    expect(await screen.findByText('It broke')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'block-coffee' })).toBeInTheDocument();

    isBroken = false;
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('2 WCU')).toBeInTheDocument();
  });

  it('should say that there are no rules', async () => {
    mockApi({
      ...routes,
      [`GET ${WEB_ACL_ROUTE}`]: {
        body: {
          webAcl: { ...webAclDetail, document: { ...webAclDetail.document, Rules: undefined } },
        },
      },
    });

    renderApp(wafPaths.webAcl(webAclKey, 'rules'));

    expect(await screen.findByText('No rules')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit rule order' })).toBeDisabled();
  });
});
