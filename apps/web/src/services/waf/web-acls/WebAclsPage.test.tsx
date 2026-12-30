import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { App } from '../../../App';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { wafPaths } from '../waf-paths';
import {
  protectedLoadBalancer,
  WEB_ACL_ROUTE,
  webAclDetail,
  webAclKey,
  webAclRoutes,
} from '../waf-test-data';

const LEAVE_DIALOG = { name: 'Leave page' };

/** The browser's back button and address bar. */
function BrowserControls() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  return (
    <>
      <button type="button" onClick={() => navigate(-1)}>
        Browser back
      </button>
      <output aria-label="Address">{pathname + search}</output>
    </>
  );
}

function renderBrowser(...initialEntries: string[]) {
  render(
    <MemoryRouter initialEntries={initialEntries} initialIndex={initialEntries.length - 1}>
      <App />
      <BrowserControls />
    </MemoryRouter>,
  );
}

const address = () => screen.getByLabelText('Address').textContent;

async function changeDescription(user: ReturnType<typeof userEvent.setup>, text: string) {
  await user.click(await screen.findByRole('button', { name: 'Edit description' }));
  const field = screen.getByRole('textbox', { name: 'Description' });
  await user.clear(field);
  await user.type(field, text);
}

describe('WebAclsPage', () => {
  it('should list the web ACLs of both scopes', async () => {
    mockApi(webAclRoutes);

    renderApp(wafPaths.webAcls);

    const row = (await screen.findByRole('link', { name: 'shop' })).closest('tr');
    expect(row).toHaveTextContent('2 rules');
    expect(row).toHaveTextContent('Not enabled');
    expect(row).toHaveTextContent('Regional');
    expect(screen.getByRole('link', { name: 'site' }).closest('tr')).toHaveTextContent(
      'CloudFront (Global)',
    );
  });

  it('should show only the web ACLs of the chosen scope', async () => {
    const user = userEvent.setup();
    mockApi(webAclRoutes);
    renderApp(wafPaths.webAcls);
    await screen.findByRole('link', { name: 'shop' });

    await user.click(screen.getByRole('button', { name: /Region scope/ }));
    await user.click(await screen.findByRole('option', { name: 'Regional' }));

    expect(screen.queryByRole('link', { name: 'site' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'shop' })).toBeInTheDocument();
  });

  it('should offer to create a web ACL when there is none', async () => {
    mockApi({ '/api/waf/web-acls': { body: { webAcls: [] } } });

    renderApp(wafPaths.webAcls);

    expect(await screen.findByText('No protection packs (web ACLs)')).toBeInTheDocument();
  });

  it('should offer a retry when the list cannot be loaded', async () => {
    const user = userEvent.setup();
    let isBroken = true;
    mockApi({
      '/api/waf/web-acls': () =>
        isBroken
          ? { status: 500, body: errorBody('InternalError', 'It broke') }
          : { body: { webAcls: [] } },
    });
    renderApp(wafPaths.webAcls);
    expect(await screen.findByText('It broke')).toBeInTheDocument();

    isBroken = false;
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('No protection packs (web ACLs)')).toBeInTheDocument();
  });
});

describe('the panels of a web ACL', () => {
  it('should open the panel of a chosen row and put it into the address', async () => {
    const user = userEvent.setup();
    mockApi(webAclRoutes);
    renderBrowser(wafPaths.webAcls);

    await user.click(await screen.findByRole('link', { name: 'shop' }));

    expect(await screen.findByRole('link', { name: /Manage rules/ })).toBeInTheDocument();
    expect(address()).toBe(wafPaths.webAcl(webAclKey));
    expect(screen.getByRole('radio', { name: 'Select shop' })).toBeChecked();
  });

  it('should open the panel of an address, as after a reload or from another page', async () => {
    mockApi(webAclRoutes);

    renderApp(wafPaths.webAcl(webAclKey, 'details'));

    expect(await screen.findByText('Protection pack (web ACL) behavior')).toBeInTheDocument();
    expect(screen.getByText('Manage shop details')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'site' })).toBeInTheDocument();
  });

  it('should go back to the last panel with the back button, and then to the list', async () => {
    const user = userEvent.setup();
    mockApi(webAclRoutes);
    renderBrowser(wafPaths.webAcls);
    await user.click(await screen.findByRole('link', { name: 'shop' }));
    await user.click(await screen.findByRole('link', { name: /Manage details/ }));
    await screen.findByText('Protection pack (web ACL) behavior');

    await user.click(screen.getByRole('button', { name: 'Browser back' }));
    expect(await screen.findByRole('link', { name: /Manage rules/ })).toBeInTheDocument();
    expect(screen.queryByText('Protection pack (web ACL) behavior')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Browser back' }));
    await waitFor(() =>
      expect(screen.queryByRole('link', { name: /Manage rules/ })).not.toBeInTheDocument(),
    );
    expect(address()).toBe(wafPaths.webAcls);
  });

  it('should take the panel out of the address when it is closed', async () => {
    const user = userEvent.setup();
    mockApi(webAclRoutes);
    renderBrowser(wafPaths.webAcl(webAclKey));
    await screen.findByRole('link', { name: /Manage rules/ });

    await user.click(screen.getByRole('button', { name: 'Close panel' }));

    expect(address()).toBe(wafPaths.webAcls);
    expect(screen.queryByRole('link', { name: /Manage rules/ })).not.toBeInTheDocument();
  });

  it('should leave the focus where it is when the page opens with a panel', async () => {
    mockApi(webAclRoutes);

    renderApp(wafPaths.webAcl(webAclKey));
    await screen.findByRole('link', { name: /Manage rules/ });

    expect(document.body).toHaveFocus();
  });

  it('should move the focus into the next panel, and to the row after the panel closed', async () => {
    const user = userEvent.setup();
    mockApi(webAclRoutes);
    renderApp(wafPaths.webAcl(webAclKey));

    (await screen.findByRole('link', { name: /Manage details/ })).focus();
    await user.keyboard('{Enter}');

    const title = await screen.findByText('Protection pack (web ACL) behavior');
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement).toContainElement(title);

    screen.getByRole('button', { name: 'Close panel' }).focus();
    await user.keyboard('{Enter}');

    await waitFor(() => expect(screen.getByRole('radio', { name: 'Select shop' })).toHaveFocus());
  });

  it('should say when the web ACL of the address does not exist', async () => {
    mockApi({
      ...webAclRoutes,
      [WEB_ACL_ROUTE]: { status: 404, body: errorBody('WAFNonexistentItemException', 'Gone') },
    });

    renderApp(wafPaths.webAcl(webAclKey, 'details'));

    expect(await screen.findByText(/There is no protection pack \(web ACL\) shop/)).toBeVisible();
  });
});

describe('a panel with unsaved input', () => {
  it('should ask before it closes, and keep the input when the user stays', async () => {
    const user = userEvent.setup();
    mockApi(webAclRoutes);
    renderBrowser(wafPaths.webAcl(webAclKey, 'details'));
    await changeDescription(user, 'A new text');

    await user.click(screen.getByRole('button', { name: 'Close panel' }));
    const dialog = await screen.findByRole('dialog', LEAVE_DIALOG);
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('dialog', LEAVE_DIALOG)).not.toBeInTheDocument());
    expect(screen.getByRole('textbox', { name: 'Description' })).toHaveValue('A new text');
    expect(address()).toBe(wafPaths.webAcl(webAclKey, 'details'));
  });

  it('should close without a save when the user leaves', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi(webAclRoutes);
    renderBrowser(wafPaths.webAcl(webAclKey, 'details'));
    await changeDescription(user, 'A new text');

    await user.click(screen.getByRole('button', { name: 'Close panel' }));
    const dialog = await screen.findByRole('dialog', LEAVE_DIALOG);
    await user.click(within(dialog).getByRole('button', { name: 'Leave' }));

    await waitFor(() => expect(screen.queryByText('Manage shop details')).not.toBeInTheDocument());
    expect(address()).toBe(wafPaths.webAcls);
    expect(getRequestBodies(fetchMock, 'PATCH', WEB_ACL_ROUTE)).toEqual([]);
  });

  it('should ask when the back button leads out of the panel', async () => {
    const user = userEvent.setup();
    mockApi(webAclRoutes);
    renderBrowser(wafPaths.webAcl(webAclKey), wafPaths.webAcl(webAclKey, 'details'));
    await changeDescription(user, 'A new text');

    await user.click(screen.getByRole('button', { name: 'Browser back' }));
    const dialog = await screen.findByRole('dialog', LEAVE_DIALOG);
    expect(screen.getByRole('textbox', { name: 'Description' })).toHaveValue('A new text');
    await user.click(within(dialog).getByRole('button', { name: 'Leave' }));

    expect(await screen.findByRole('link', { name: /Manage rules/ })).toBeInTheDocument();
  });

  it('should ask before a link leads to another page', async () => {
    const user = userEvent.setup();
    mockApi(webAclRoutes);
    renderBrowser(wafPaths.webAcl(webAclKey, 'details'));
    await changeDescription(user, 'A new text');

    await user.click(screen.getByRole('link', { name: 'View dashboard of site' }));
    expect(await screen.findByRole('dialog', LEAVE_DIALOG)).toBeInTheDocument();
    expect(address()).toBe(wafPaths.webAcl(webAclKey, 'details'));

    await user.click(screen.getByRole('button', { name: 'Leave' }));
    await waitFor(() => expect(address()).toContain('/dashboard'));
  });

  it('should ask before Enter in the service search leads to another page', async () => {
    const user = userEvent.setup();
    mockApi(webAclRoutes);
    renderBrowser(wafPaths.webAcl(webAclKey, 'details'));
    await changeDescription(user, 'A new text');

    await user.type(screen.getByRole('combobox', { name: /^Search services/ }), 'sqs{Enter}');

    expect(await screen.findByRole('dialog', LEAVE_DIALOG)).toBeInTheDocument();
    expect(address()).toBe(wafPaths.webAcl(webAclKey, 'details'));
  });
});

describe('leaving a panel with unsaved input by the buttons of the page', () => {
  const CREATE = 'Create protection pack (web ACL)';

  it.each([
    ['the create button', ['button', CREATE], wafPaths.createWebAcl],
    ['the menu', ['menuitem', 'Manage logging configuration'], wafPaths.logging(webAclKey)],
    ['the menu', ['menuitem', 'View dashboard'], wafPaths.dashboard(webAclKey)],
    ['the menu', ['menuitem', 'Manage rules'], wafPaths.webAcl(webAclKey, 'rules')],
  ])('should ask before %s leads to %j', async (_way, [role = '', name], target) => {
    const user = userEvent.setup();
    mockApi(webAclRoutes);
    renderBrowser(wafPaths.webAcl(webAclKey, 'details'));
    await changeDescription(user, 'A new text');

    if (role === 'menuitem') await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole(role, { name }));
    const dialog = await screen.findByRole('dialog', LEAVE_DIALOG);
    expect(screen.getByRole('textbox', { name: 'Description' })).toHaveValue('A new text');
    await user.click(within(dialog).getByRole('button', { name: 'Leave' }));

    await waitFor(() => expect(address()).toBe(target));
    expect(screen.queryByRole('dialog', LEAVE_DIALOG)).not.toBeInTheDocument();
  });

  it('should keep the input when the user stays', async () => {
    const user = userEvent.setup();
    mockApi(webAclRoutes);
    renderBrowser(wafPaths.webAcl(webAclKey, 'details'));
    await changeDescription(user, 'A new text');

    await user.click(screen.getByRole('button', { name: CREATE }));
    const dialog = await screen.findByRole('dialog', LEAVE_DIALOG);
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('dialog', LEAVE_DIALOG)).not.toBeInTheDocument());
    expect(screen.getByRole('textbox', { name: 'Description' })).toHaveValue('A new text');
    expect(address()).toBe(wafPaths.webAcl(webAclKey, 'details'));
  });
});

describe('deleting a web ACL', () => {
  it('should delete it from the menu after the typed confirmation', async () => {
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi({
      ...webAclRoutes,
      '/api/waf/web-acls': () => ({
        body: { webAcls: isDeleted ? [] : [webAclDetail].map((acl) => ({ ...acl, ruleCount: 2 })) },
      }),
      [`DELETE ${WEB_ACL_ROUTE}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderBrowser(wafPaths.webAcl(webAclKey));
    await screen.findByRole('link', { name: /Manage rules/ });

    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(
      await screen.findByRole('menuitem', { name: 'Delete protection pack (web ACL)' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Delete shop' });
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('Protection pack (web ACL) shop was deleted.')).toBeVisible();
    await waitFor(() => expect(address()).toBe(wafPaths.webAcls));
  });

  it('should not offer it for one that protects a resource', async () => {
    const user = userEvent.setup();
    mockApi({
      ...webAclRoutes,
      [`${WEB_ACL_ROUTE}/resources`]: { body: { resources: [protectedLoadBalancer] } },
    });
    renderApp(wafPaths.webAcl(webAclKey));
    await screen.findByRole('link', { name: /Manage rules/ });

    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(
      await screen.findByRole('menuitem', { name: 'Delete protection pack (web ACL)' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Delete shop' });
    await user.type(within(dialog).getByRole('textbox'), 'delete');

    expect(within(dialog).getByText(/Disassociate them first/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Delete' })).toBeDisabled();
  });

  it('should say why one with a deleted resource stays', async () => {
    const user = userEvent.setup();
    mockApi({
      ...webAclRoutes,
      [`${WEB_ACL_ROUTE}/resources`]: {
        body: { resources: [{ ...protectedLoadBalancer, name: null }] },
      },
    });
    renderApp(wafPaths.webAcl(webAclKey));
    await screen.findByRole('link', { name: /Manage rules/ });

    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(
      await screen.findByRole('menuitem', { name: 'Delete protection pack (web ACL)' }),
    );

    expect(await screen.findByText(/protects a resource that no longer exists/)).toBeVisible();
  });
});
