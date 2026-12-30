import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, renderApp } from '../../../test/test-utils';
import {
  DISTRIBUTION_ID,
  FUNCTION_ARN,
  mockCloudFront,
  sampleDistribution,
} from '../cloudfront-test-data';
import type { FunctionDetail } from '../cloudfront-types';
import { fromEventJson, NEW_TEST_FORM, toEventJson, validateTestEvent } from './test-event';

const FUNCTIONS_API = '/api/cloudfront/functions';
const FUNCTION_API = `${FUNCTIONS_API}/rewrite`;
const FUNCTIONS_PAGE = '/cloudfront/functions';
const FUNCTION_PAGE = `${FUNCTIONS_PAGE}/details/rewrite`;
const CODE = 'function handler(event) {\n  return event.request;\n}\n';
const NEW_CODE = `${CODE}// new`;
const CHANGED_AT = '2027-01-05T10:00:00.000Z';

const sampleFunction: FunctionDetail = {
  name: 'rewrite',
  arn: FUNCTION_ARN,
  description: 'Adds index.html',
  status: 'DEPLOYED',
  development: {
    runtime: 'cloudfront-js-2.0',
    code: CODE,
    lastModifiedAt: CHANGED_AT,
    eTag: 'tag-1',
  },
  live: { runtime: 'cloudfront-js-2.0', code: CODE, lastModifiedAt: CHANGED_AT },
  keyValueStores: [],
  tags: { team: 'web' },
  associations: [
    {
      distributionId: DISTRIBUTION_ID,
      description: 'Site of the shop',
      pathPattern: null,
      event: 'viewerRequestFunction',
    },
  ],
};

type Routes = Parameters<typeof mockCloudFront>[0];

/** The page of a function whose stored code is `stored.code`, which a test can change. */
function mockFunction(routes: Routes = {}, edgeFunction: FunctionDetail = sampleFunction) {
  const stored = { code: edgeFunction.development.code };
  const fetchMock = mockCloudFront({
    [FUNCTION_API]: () => ({
      body: {
        function: {
          ...edgeFunction,
          development: { ...edgeFunction.development, code: stored.code },
        },
      },
    }),
    [`PUT ${FUNCTION_API}/code`]: ({ body }) => {
      const change = body as { code: string; loaded: string };
      if (change.loaded !== stored.code) {
        return { status: 409, body: errorBody('ChangedSinceOpened', 'It was changed.') };
      }
      stored.code = change.code;
      return { status: 204 };
    },
    ...routes,
  });
  return { fetchMock, stored };
}

async function openFunction(tab = 'build'): Promise<UserEvent> {
  renderApp(`${FUNCTION_PAGE}?tab=${tab}`);
  await screen.findByRole('heading', { name: 'rewrite', level: 1 });
  return userEvent.setup();
}

async function editor(name = 'Code of the development stage'): Promise<HTMLElement> {
  return screen.findByRole('textbox', { name });
}

describe('the list of functions', () => {
  it('should show each function with its status', async () => {
    mockCloudFront();
    renderApp(FUNCTIONS_PAGE);

    expect(await screen.findByRole('link', { name: 'rewrite' })).toHaveAttribute(
      'href',
      FUNCTION_PAGE,
    );
    const row = screen.getByRole('row', { name: /draft/ });
    expect(within(row).getByText('Unpublished')).toBeInTheDocument();
    expect(screen.getByText('Deployed')).toBeInTheDocument();
  });

  it('should delete a function, and say why when one is in use', async () => {
    let isInUse = true;
    mockCloudFront({
      [`DELETE ${FUNCTION_API}`]: () => {
        if (!isInUse) return { status: 204 };
        isInUse = false;
        return { status: 409, body: errorBody('FunctionInUse', 'It is in use by 1 distributions') };
      },
    });
    renderApp(FUNCTIONS_PAGE);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('radio', { name: /rewrite/ }));
    for (const message of [/in use by 1 distributions/, /^Function rewrite was deleted/]) {
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      await user.type(screen.getByRole('textbox', { name: /To confirm deletion/ }), 'delete');
      const dialog = screen.getByRole('dialog');
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
      expect(await screen.findByText(message)).toBeInTheDocument();
    }
  });
});

describe('the form of a new function', () => {
  it('should create a function and open its page', async () => {
    const { fetchMock } = mockFunction({
      [`POST ${FUNCTIONS_API}`]: { status: 201, body: { function: { name: 'rewrite' } } },
    });
    renderApp(`${FUNCTIONS_PAGE}/create`);
    const user = userEvent.setup();
    const name = await screen.findByRole('textbox', { name: 'Function name' });

    await user.type(name, 'my function');
    await user.click(screen.getByRole('button', { name: 'Create' }));
    expect(screen.getByText(/^Enter up to 64 letters/)).toBeInTheDocument();
    await user.clear(name);
    await user.type(name, 'rewrite');
    await user.click(screen.getByRole('radio', { name: /^cloudfront-js-1\.0/ }));
    await user.click(screen.getByRole('button', { name: 'Create' }));

    expect(await screen.findByText('Function rewrite was created.')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'rewrite', level: 1 })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', FUNCTIONS_API)).toEqual([
      { name: 'rewrite', description: '', runtime: 'cloudfront-js-1.0', tags: {} },
    ]);
  });
});

describe('the page of a function', () => {
  it('should be there for a function named create too', async () => {
    mockCloudFront({
      [FUNCTIONS_API]: { body: { functions: [{ ...sampleFunction, name: 'create' }] } },
      [`${FUNCTIONS_API}/create`]: { body: { function: { ...sampleFunction, name: 'create' } } },
    });
    renderApp(FUNCTIONS_PAGE);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('link', { name: 'create' }));

    expect(await screen.findByRole('heading', { name: 'create', level: 1 })).toBeInTheDocument();
    expect(await editor()).toHaveValue(CODE);
  });

  it('should save the code', async () => {
    const { fetchMock } = mockFunction();
    const user = await openFunction();
    const save = screen.getByRole('button', { name: 'Save changes' });
    expect(save).toBeDisabled();

    fireEvent.change(await editor(), { target: { value: NEW_CODE } });
    await user.click(save);

    expect(await screen.findByText('The code of rewrite was saved.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${FUNCTION_API}/code`)).toEqual([
      { code: NEW_CODE, loaded: CODE },
    ]);
    expect(save).toBeDisabled();
    expect(await editor()).toHaveValue(NEW_CODE);
  });

  it('should keep typed code when it was changed elsewhere, and save it over that', async () => {
    const { stored } = mockFunction();
    const user = await openFunction();

    fireEvent.change(await editor(), { target: { value: NEW_CODE } });
    stored.code = 'var other;';
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText(/changed since you opened this page/)).toBeInTheDocument();
    expect(await editor()).toHaveValue(NEW_CODE);
    await user.click(screen.getByRole('button', { name: 'Show the stored code' }));
    expect(screen.getByText('var other;')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(stored.code).toBe(NEW_CODE));
    expect(screen.queryByText(/changed since you opened this page/)).not.toBeInTheDocument();
  });

  it('should refuse code of more than 10 KB', async () => {
    mockFunction();
    await openFunction();

    fireEvent.change(await editor(), { target: { value: 'x'.repeat(10_241) } });

    expect(screen.getByText(/^The code can have up to 10 KB/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  });

  it('should keep unsaved code in other tabs, and ask before a link loses it', async () => {
    mockFunction();
    const user = await openFunction();
    fireEvent.change(await editor(), { target: { value: NEW_CODE } });

    await user.click(screen.getByRole('tab', { name: 'Test' }));
    expect(screen.getByText(/The test runs the saved code\.$/)).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Publish' }));
    expect(screen.getByText(/Only the saved code is published\.$/)).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: new RegExp(DISTRIBUTION_ID) }));
    await user.click(screen.getByRole('button', { name: 'View distribution' }));
    const dialog = screen.getByRole('dialog', { name: 'Leave without saving the code?' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await user.click(screen.getByRole('tab', { name: 'Build' }));
    expect(await editor()).toHaveValue(NEW_CODE);

    await user.click(screen.getAllByRole('link', { name: 'Functions' })[0]!);
    await user.click(screen.getByRole('button', { name: 'Leave' }));
    expect(await screen.findByRole('heading', { name: 'Functions', level: 1 })).toBeInTheDocument();
  });

  it('should show the live code, and none before the first publish', async () => {
    mockFunction({}, { ...sampleFunction, live: null, associations: [] });
    const user = await openFunction();

    await user.click(screen.getByRole('button', { name: 'Live' }));
    expect(screen.getByText('No live stage')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Publish' }));
    expect(screen.getByRole('button', { name: 'Add association' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should change the details, and keep the change of another client', async () => {
    let edgeFunction = sampleFunction;
    const { fetchMock } = mockFunction({
      [FUNCTION_API]: () => ({ body: { function: edgeFunction } }),
      [`PUT ${FUNCTION_API}/details`]: () => {
        if (edgeFunction !== sampleFunction) return { status: 204 };
        edgeFunction = {
          ...sampleFunction,
          description: 'Theirs',
          development: { ...sampleFunction.development, runtime: 'cloudfront-js-1.0' },
        };
        return { status: 409, body: errorBody('ChangedSinceOpened', 'It was changed.') };
      },
    });
    const user = await openFunction();

    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit function details' });
    const description = within(dialog).getByRole('textbox', { name: /^Description/ });
    await user.clear(description);
    await user.type(description, 'Mine');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    expect(await within(dialog).findByText('Description: Theirs')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Function rewrite was updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${FUNCTION_API}/details`)[1]).toEqual({
      description: 'Mine',
      runtime: 'cloudfront-js-1.0',
      loaded: { description: 'Theirs', runtime: 'cloudfront-js-1.0' },
    });
  });

  it('should save the tags', async () => {
    const { fetchMock } = mockFunction({ [`PUT ${FUNCTION_API}/tags`]: { status: 204 } });
    const user = await openFunction();

    await user.click(screen.getByRole('button', { name: 'Manage tags' }));
    const dialog = screen.getByRole('dialog', { name: 'Manage tags' });
    await user.click(within(dialog).getByRole('button', { name: /^Remove/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('The tags were updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${FUNCTION_API}/tags`)).toEqual([
      { tags: {}, loaded: { team: 'web' } },
    ]);
  });

  it('should name the key value store of a function', async () => {
    const arn = 'arn:aws:cloudfront::000000000000:key-value-store/1';
    mockFunction({}, { ...sampleFunction, keyValueStores: [{ arn, name: 'paths' }] });
    await openFunction();

    expect(screen.getByRole('heading', { name: /^Associated KeyValueStore/ })).toBeInTheDocument();
    expect(screen.getByText('paths')).toBeInTheDocument();
  });

  it('should say that a function is missing', async () => {
    mockCloudFront({
      [FUNCTION_API]: { status: 404, body: errorBody('NoSuchFunctionExists', 'Not there.') },
    });
    renderApp(FUNCTION_PAGE);

    expect(await screen.findByText('The function rewrite does not exist.')).toBeInTheDocument();
  });
});

describe('the test of a function', () => {
  it('should run the function with the event of the fields', async () => {
    const { fetchMock } = mockFunction({
      [`POST ${FUNCTION_API}/test`]: {
        body: {
          testResult: {
            output: '{"request":{"uri":"/a"}}',
            errorMessage: null,
            logs: ['seen'],
            computeUtilization: 5,
          },
        },
      },
    });
    const user = await openFunction('test');

    await user.click(screen.getByRole('button', { name: 'Add header' }));
    await user.click(screen.getByRole('button', { name: 'Run test' }));
    expect(screen.getByText('Enter a name for each header.')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'Name of header 1' }), 'X-Shop');
    await user.type(screen.getByRole('textbox', { name: 'Value of header 1' }), 'yes');
    await user.click(screen.getByRole('button', { name: 'Run test' }));

    expect(await screen.findByText('Success')).toBeInTheDocument();
    expect(screen.getByText('seen')).toBeInTheDocument();
    expect(screen.getByText(/"uri": "\/a"/)).toBeInTheDocument();
    const [body] = getRequestBodies(fetchMock, 'POST', `${FUNCTION_API}/test`) as {
      stage: string;
      event: string;
    }[];
    expect(body?.stage).toBe('DEVELOPMENT');
    expect(JSON.parse(body?.event ?? '')).toMatchObject({
      context: { eventType: 'viewer-request' },
      request: { uri: '/index.html', headers: { 'x-shop': { value: 'yes' } } },
    });
    // The result and the event are still there after a look at another tab
    await user.click(screen.getByRole('tab', { name: 'Build' }));
    await user.click(screen.getByRole('tab', { name: 'Test' }));
    expect(screen.getByText('Success')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Value of header 1' })).toHaveValue('yes');
  });

  it('should show the error of the function', async () => {
    mockFunction({
      [`POST ${FUNCTION_API}/test`]: {
        body: {
          testResult: { output: '', errorMessage: 'broken', logs: [], computeUtilization: null },
        },
      },
    });
    const user = await openFunction('test');

    await user.click(screen.getByRole('button', { name: 'Run test' }));

    expect(await screen.findByText('Failed')).toBeInTheDocument();
    expect(screen.getByText('broken')).toBeInTheDocument();
  });

  it('should run an event that was edited as JSON', async () => {
    const { fetchMock } = mockFunction({
      [`POST ${FUNCTION_API}/test`]: {
        body: {
          testResult: { output: '{}', errorMessage: null, logs: [], computeUtilization: 1 },
        },
      },
    });
    const user = await openFunction('test');

    await user.click(screen.getByRole('button', { name: 'Edit event JSON' }));
    fireEvent.change(await editor('Event JSON'), { target: { value: '[1]' } });
    await user.click(screen.getByRole('button', { name: 'Run test' }));
    expect(screen.getByText('Enter the event as a JSON object.')).toBeInTheDocument();
    fireEvent.change(await editor('Event JSON'), { target: { value: '{"version":"1.0"}' } });
    await user.click(screen.getByRole('button', { name: 'Run test' }));

    expect(await screen.findByText('Success')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${FUNCTION_API}/test`)).toEqual([
      { stage: 'DEVELOPMENT', event: '{"version":"1.0"}' },
    ]);
    expect(screen.getByRole('button', { name: 'Edit event fields' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should go from the fields to the JSON and back without a loss', () => {
    const values = {
      ...NEW_TEST_FORM.values,
      eventType: 'viewer-response' as const,
      headers: [{ name: 'accept', value: 'text/html' }],
      queryStrings: [
        { name: 'page', value: '1' },
        { name: 'page', value: '2' },
      ],
      responseCookies: [{ name: 'theme', value: 'dark' }],
    };

    expect(fromEventJson(toEventJson(values))).toEqual(values);
    expect(JSON.parse(toEventJson(values)).request.querystring).toEqual({
      page: { value: '1', multiValue: [{ value: '1' }, { value: '2' }] },
    });
    expect(fromEventJson(toEventJson(values).replace('"dark"', '"dark", "attributes": "a"'))).toBe(
      null,
    );
  });

  it('should check only the fields of the event type', () => {
    const values = { ...NEW_TEST_FORM.values, path: 'index.html', statusCode: 'x' };

    expect(Object.keys(validateTestEvent(values))).toEqual(['path']);
    expect(Object.keys(validateTestEvent({ ...values, eventType: 'viewer-response' }))).toEqual([
      'path',
      'statusCode',
    ]);
  });
});

describe('publish and associations', () => {
  it('should publish the code that the page shows', async () => {
    let isStale = true;
    const { fetchMock } = mockFunction(
      {
        [`POST ${FUNCTION_API}/publish`]: () => {
          if (!isStale) return { status: 204 };
          isStale = false;
          return { status: 409, body: errorBody('ChangedSinceOpened', 'It was changed.') };
        },
      },
      {
        ...sampleFunction,
        live: { runtime: 'cloudfront-js-1.0', code: 'old', lastModifiedAt: CHANGED_AT },
      },
    );
    const user = await openFunction('publish');
    expect(screen.getByText(/^The development stage differs/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Publish function' }));
    expect(await screen.findByText(/^Nothing was published/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Publish function' }));

    expect(
      await screen.findByText('Function rewrite was published to the live stage.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${FUNCTION_API}/publish`)).toEqual([
      { eTag: 'tag-1' },
      { eTag: 'tag-1' },
    ]);
  });

  it('should add an association to a behavior whose event is free', async () => {
    const { fetchMock } = mockFunction({
      [`/api/cloudfront/distributions/${DISTRIBUTION_ID}`]: {
        body: {
          distribution: {
            ...sampleDistribution,
            behaviors: sampleDistribution.behaviors.map((behavior) =>
              behavior.pathPattern === null
                ? {
                    ...behavior,
                    viewerRequestFunction: {
                      kind: 'cloudfront-function',
                      arn: FUNCTION_ARN,
                      includesBody: false,
                    },
                  }
                : behavior,
            ),
          },
        },
      },
      [`POST ${FUNCTION_API}/associations`]: { status: 201, body: { association: {} } },
    });
    const user = await openFunction('publish');

    await user.click(screen.getByRole('button', { name: 'Add association' }));
    const dialog = screen.getByRole('dialog', { name: 'Add association' });
    await user.click(within(dialog).getByRole('button', { name: 'Add association' }));
    expect(within(dialog).getByText('Choose a distribution.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: /^Distribution/ }));
    await user.click(await screen.findByRole('option', { name: new RegExp(DISTRIBUTION_ID) }));
    await user.click(within(dialog).getByRole('button', { name: /^Cache behavior/ }));
    expect(await screen.findByRole('option', { name: /^Default \(\*\)/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.click(screen.getByRole('option', { name: /^\/images\/\*/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Add association' }));

    expect(await screen.findByText(/^The function was associated with/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${FUNCTION_API}/associations`)).toEqual([
      {
        distributionId: DISTRIBUTION_ID,
        event: 'viewerRequestFunction',
        pathPattern: '/images/*',
      },
    ]);
  });

  it('should remove an association', async () => {
    const removed: string[] = [];
    mockFunction({
      [`DELETE ${FUNCTION_API}/associations?distributionId=${DISTRIBUTION_ID}&event=viewerRequestFunction`]:
        () => {
          removed.push('default');
          return { status: 204 };
        },
    });
    const user = await openFunction('publish');

    await user.click(screen.getByRole('radio', { name: new RegExp(DISTRIBUTION_ID) }));
    await user.click(screen.getByRole('button', { name: 'Remove association' }));
    const dialog = screen.getByRole('dialog', { name: 'Remove association' });
    await user.click(within(dialog).getByRole('button', { name: 'Remove association' }));

    expect(await screen.findByText(/^The association with .* was removed\.$/)).toBeInTheDocument();
    expect(removed).toEqual(['default']);
  });
});
