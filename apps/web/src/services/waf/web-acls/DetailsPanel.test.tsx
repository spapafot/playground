import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { wafPaths } from '../waf-paths';
import {
  protectedLoadBalancer,
  WEB_ACL_ROUTE,
  webAclDetail,
  webAclKey,
  webAclRoutes,
} from '../waf-test-data';
import type { WebAclDocument } from '../waf-types';

const SAVED_MESSAGE = 'The details of shop were saved.';

function withDocument(changes: Partial<WebAclDocument>, description = 'For the shop') {
  return {
    body: {
      webAcl: { ...webAclDetail, description, document: { ...webAclDetail.document, ...changes } },
    },
  };
}

async function openDetails() {
  renderApp(wafPaths.webAcl(webAclKey, 'details'));
  await screen.findByText('Protection pack (web ACL) behavior');
}

const save = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: 'Save' }));

describe('DetailsPanel', () => {
  it('should send only the setting that was changed, with the value it had', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...webAclRoutes, [`PATCH ${WEB_ACL_ROUTE}`]: { status: 204 } });
    await openDetails();

    const field = screen.getByRole('spinbutton', { name: 'CAPTCHA' });
    await user.clear(field);
    await user.type(field, '600');
    await save(user);

    expect(await screen.findByText(SAVED_MESSAGE)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', WEB_ACL_ROUTE)).toEqual([
      { settings: { captchaImmunityTime: 600 }, loaded: { captchaImmunityTime: null } },
    ]);
  });

  it('should save a block with an own response as the default action', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...webAclRoutes, [`PATCH ${WEB_ACL_ROUTE}`]: { status: 204 } });
    await openDetails();

    await user.click(screen.getByRole('button', { name: 'Configure' }));
    await user.click(screen.getByRole('button', { name: 'Block' }));
    await user.click(screen.getByRole('checkbox', { name: 'Enable' }));
    const code = screen.getByRole('textbox', { name: 'Response code' });
    await user.clear(code);
    await user.type(code, '429');
    await user.click(screen.getByRole('button', { name: /Response body/ }));
    await user.click(await screen.findByRole('option', { name: 'busy' }));
    await save(user);

    await screen.findByText(SAVED_MESSAGE);
    expect(getRequestBodies(fetchMock, 'PATCH', WEB_ACL_ROUTE)).toEqual([
      {
        settings: {
          defaultAction: {
            Block: { CustomResponse: { ResponseCode: 429, CustomResponseBodyKey: 'busy' } },
          },
        },
        loaded: { defaultAction: { Allow: {} } },
      },
    ]);
  });

  it('should not send input that WAF refuses', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi(webAclRoutes);
    await openDetails();

    await user.click(screen.getByRole('button', { name: 'Add token domain' }));
    await user.type(
      screen.getByRole('textbox', { name: 'Token domain 1' }),
      'https://www.example.com',
    );
    await save(user);

    expect(await screen.findByText(/Enter a domain name without a protocol/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', WEB_ACL_ROUTE)).toEqual([]);
  });

  it('should say when a setting was changed elsewhere, and save over it only then', async () => {
    const user = userEvent.setup();
    let isChangedElsewhere = false;
    const fetchMock = mockApi({
      ...webAclRoutes,
      [`GET ${WEB_ACL_ROUTE}`]: () =>
        isChangedElsewhere
          ? withDocument(
              { TokenDomains: ['example.com'], DefaultAction: { Block: {} } },
              'Changed by somebody else',
            )
          : withDocument({}),
      [`PATCH ${WEB_ACL_ROUTE}`]: () => {
        if (isChangedElsewhere) return { status: 204 };
        isChangedElsewhere = true;
        return { status: 409, body: errorBody('ChangedSinceOpened', 'It changed') };
      },
    });
    await openDetails();
    await user.click(screen.getByRole('button', { name: 'Edit description' }));
    const field = screen.getByRole('textbox', { name: 'Description' });
    await user.clear(field);
    await user.type(field, 'Changed by me');

    await save(user);
    expect(await screen.findByText(/The details changed since you opened/)).toBeInTheDocument();
    expect(screen.getByText('Description: Changed by somebody else')).toBeInTheDocument();
    expect(field).toHaveValue('Changed by me');
    // What the user left alone shows the new state
    expect(screen.getByRole('textbox', { name: 'Token domain 1' })).toHaveValue('example.com');

    await save(user);
    await screen.findByText(SAVED_MESSAGE);
    expect(getRequestBodies(fetchMock, 'PATCH', WEB_ACL_ROUTE)[1]).toEqual({
      settings: { description: 'Changed by me' },
      loaded: { description: 'Changed by somebody else' },
    });
  });

  it('should say which settings have no effect in the emulator', async () => {
    mockApi(webAclRoutes);

    await openDetails();

    expect(screen.getByRole('group', { name: /Default immunity time/ })).toHaveTextContent(
      'The emulator stores them, but gives out no tokens.',
    );
    expect(screen.getByRole('group', { name: /Token domains/ })).toHaveTextContent(
      'The emulator stores the domains, but gives out no tokens.',
    );
  });

  it('should show the capacity and the tags', async () => {
    mockApi(webAclRoutes);

    await openDetails();

    expect(screen.getByText('4 / 5000')).toBeInTheDocument();
    expect(screen.getByText('team')).toBeInTheDocument();
  });

  it('should not offer to delete a web ACL that protects a resource', async () => {
    mockApi({
      ...webAclRoutes,
      [`${WEB_ACL_ROUTE}/resources`]: { body: { resources: [protectedLoadBalancer] } },
    });

    await openDetails();

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Delete' })).toHaveAttribute(
        'aria-disabled',
        'true',
      ),
    );
  });

  it('should delete the web ACL and close the panel', async () => {
    const user = userEvent.setup();
    mockApi({ ...webAclRoutes, [`DELETE ${WEB_ACL_ROUTE}`]: { status: 204 } });
    await openDetails();

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete shop' });
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('Protection pack (web ACL) shop was deleted.')).toBeVisible();
    await waitFor(() => expect(screen.queryByText('Manage shop details')).not.toBeInTheDocument());
  });
});
