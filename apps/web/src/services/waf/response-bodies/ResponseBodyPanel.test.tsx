import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { wafPaths } from '../waf-paths';
import { WEB_ACL_ROUTE, webAclDetail, webAclKey, webAclRoutes } from '../waf-test-data';

const BODY_ROUTE = `${WEB_ACL_ROUTE}/response-bodies/busy`;

describe('the custom response bodies of a web ACL', () => {
  it('should create a response body', async () => {
    const user = userEvent.setup();
    const route = `${WEB_ACL_ROUTE}/response-bodies/denied`;
    const fetchMock = mockApi({ ...webAclRoutes, [`PUT ${route}`]: { status: 204 } });
    renderApp(wafPaths.webAcl(webAclKey, 'response-bodies'));

    await user.click(
      await screen.findByRole('button', { name: 'Create new custom response body' }),
    );
    await user.type(
      await screen.findByRole('textbox', { name: 'Response body object name' }),
      'denied',
    );
    fireEvent.change(screen.getByRole('textbox', { name: 'Response body' }), {
      target: { value: '{"error":"denied"}' },
    });
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Custom response body denied was saved.')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'busy' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', route)).toEqual([
      {
        body: { ContentType: 'APPLICATION_JSON', Content: '{"error":"denied"}' },
        loaded: null,
      },
    ]);
  });

  it('should refuse a body of more than 4 KB', async () => {
    const user = userEvent.setup();
    mockApi(webAclRoutes);
    renderApp(wafPaths.webAcl(webAclKey, 'response-body', 'busy'));

    fireEvent.change(await screen.findByRole('textbox', { name: 'Response body' }), {
      target: { value: 'ä'.repeat(2049) },
    });
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('textbox', { name: 'Response body' })).toBeInvalid();
  });

  it('should show the stored text when somebody else changed it, and replace it then', async () => {
    const user = userEvent.setup();
    const changed = { ContentType: 'TEXT_PLAIN', Content: 'Changed elsewhere' };
    let isChanged = false;
    const fetchMock = mockApi({
      ...webAclRoutes,
      [`GET ${WEB_ACL_ROUTE}`]: () => ({
        body: {
          webAcl: {
            ...webAclDetail,
            document: {
              ...webAclDetail.document,
              ...(isChanged && { CustomResponseBodies: { busy: changed } }),
            },
          },
        },
      }),
      [`PUT ${BODY_ROUTE}`]: () => {
        if (isChanged) return { status: 204 };
        isChanged = true;
        return { status: 409, body: errorBody('ChangedSinceOpened', 'It changed') };
      },
    });
    renderApp(wafPaths.webAcl(webAclKey, 'response-body', 'busy'));
    fireEvent.change(await screen.findByRole('textbox', { name: 'Response body' }), {
      target: { value: 'Mine' },
    });

    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Changed elsewhere')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await screen.findByText('Custom response body busy was saved.');
    expect(getRequestBodies(fetchMock, 'PUT', BODY_ROUTE)[1]).toEqual({
      body: { ContentType: 'TEXT_PLAIN', Content: 'Mine' },
      loaded: changed,
    });
  });

  it('should keep the refusal of WAF in the dialog when a rule uses the body', async () => {
    const user = userEvent.setup();
    mockApi({
      ...webAclRoutes,
      [`DELETE ${BODY_ROUTE}`]: {
        status: 400,
        body: errorBody('WAFInvalidParameterException', 'A rule references it'),
      },
    });
    renderApp(wafPaths.webAcl(webAclKey, 'response-body', 'busy'));

    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete busy' });
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await within(dialog).findByText('A rule references it')).toBeInTheDocument();
  });

  it('should say when the body of the address does not exist', async () => {
    mockApi(webAclRoutes);

    renderApp(wafPaths.webAcl(webAclKey, 'response-body', 'gone'));

    expect(await screen.findByText(/There is no custom response body gone/)).toBeInTheDocument();
  });
});
