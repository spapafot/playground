import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, renderApp } from '../../../test/test-utils';
import {
  ALL_VIEWER_EXCEPT_HOST,
  defaultBehavior,
  DISTRIBUTION_API,
  DISTRIBUTION_PATH,
  FUNCTION_ARN,
  KEY_GROUP_ID,
  legacyBehavior,
  mockChangedElsewhere,
  mockCloudFront,
  sampleDistribution,
} from '../cloudfront-test-data';
import type { Behavior } from '../cloudfront-types';

const BEHAVIORS = `${DISTRIBUTION_API}/behaviors`;
const ORDER = `${DISTRIBUTION_API}/behavior-order`;

async function choose(user: UserEvent, field: RegExp, option: RegExp): Promise<void> {
  await user.click(screen.getByRole('button', { name: field }));
  await user.click(await screen.findByRole('option', { name: option }));
}

async function openTab(): Promise<UserEvent> {
  renderApp(`${DISTRIBUTION_PATH}?tab=behaviors`);
  await screen.findByRole('rowheader', { name: '/images/*' });
  return userEvent.setup();
}

function shownPatterns(): (string | null)[] {
  return screen.getAllByRole('rowheader').map((header) => header.textContent);
}

describe('the form of a behavior', () => {
  it('should create a behavior', async () => {
    const fetchMock = mockCloudFront({
      [`POST ${BEHAVIORS}`]: { status: 201, body: { behavior: { pathPattern: '/api/*' } } },
    });
    renderApp(`${DISTRIBUTION_PATH}/behaviors/create`);
    const user = userEvent.setup();
    const pattern = await screen.findByRole('textbox', { name: /^Path pattern/ });

    await user.type(pattern, '/old/*');
    await user.click(screen.getByRole('button', { name: 'Create behavior' }));
    expect(screen.getByText(/^Another behavior of the distribution/)).toBeInTheDocument();
    expect(screen.getByText('Choose an origin or an origin group.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Cache policy/ })).toHaveTextContent(
      'CachingDisabled',
    );
    await user.clear(pattern);
    await user.type(pattern, '/api/*');
    await choose(user, /^Origin and origin groups/, /^both/);
    await choose(user, /^Cache policy/, /^shop-cache/);
    await user.click(screen.getByRole('radio', { name: /^GET, HEAD, OPTIONS$/ }));
    await user.click(screen.getByRole('checkbox', { name: /OPTIONS/ }));
    await user.click(screen.getByRole('button', { name: 'Create behavior' }));

    expect(await screen.findByText('Behavior /api/* was created.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', BEHAVIORS)).toEqual([
      {
        ...defaultBehavior,
        pathPattern: '/api/*',
        targetOriginId: 'both',
        cachePolicyId: 'own-cache',
        allowedMethods: ['GET', 'HEAD', 'OPTIONS'],
        cachedMethods: ['GET', 'HEAD', 'OPTIONS'],
      },
    ]);
  });

  it('should run functions at the events that the user chose', async () => {
    const version = 'arn:aws:lambda:us-east-1:000000000000:function:edge:3';
    const fetchMock = mockCloudFront({ [`PUT ${BEHAVIORS}`]: { status: 204 } });
    renderApp(`${DISTRIBUTION_PATH}/behaviors/edit`);
    const user = userEvent.setup();

    await screen.findByRole('heading', { name: /^Function associations/ });
    await choose(user, /^Function type of Viewer request/, /^Lambda@Edge/);
    await user.type(
      screen.getByRole('textbox', { name: 'Lambda function ARN of Viewer request' }),
      version.replace(/:3$/, ''),
    );
    await choose(user, /^Function type of Viewer response/, /^CloudFront Functions/);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getByText(/It ends with the number of the version\.$/)).toBeInTheDocument();
    expect(screen.getByText('Choose a function.')).toBeInTheDocument();

    // A function without a live stage can't be chosen
    await user.click(screen.getByRole('button', { name: /^Function of Viewer response/ }));
    expect(await screen.findByRole('option', { name: /^rewrite/ })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /^draft/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('option', { name: /^rewrite/ }));
    await user.type(
      screen.getByRole('textbox', { name: 'Lambda function ARN of Viewer request' }),
      ':3',
    );
    expect(screen.getByText(/^Choose the same type for both viewer events/)).toBeInTheDocument();

    await choose(user, /^Function type of Viewer request/, /^CloudFront Functions/);
    await choose(user, /^Function of Viewer request/, /^rewrite/);
    await choose(user, /^Function type of Viewer response/, /^No association/);
    expect(screen.queryByText(/doesn't run them/)).not.toBeInTheDocument();
    await choose(user, /^Function type of Origin request/, /^Lambda@Edge/);
    await user.type(
      screen.getByRole('textbox', { name: 'Lambda function ARN of Origin request' }),
      version,
    );
    await user.click(screen.getByRole('checkbox', { name: 'Include body of Origin request' }));
    expect(screen.getByText(/doesn't run them/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Behavior Default (*) was updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', BEHAVIORS)).toEqual([
      {
        ...defaultBehavior,
        viewerRequestFunction: {
          kind: 'cloudfront-function',
          arn: FUNCTION_ARN,
          includesBody: false,
        },
        originRequestFunction: { kind: 'lambda', arn: version, includesBody: true },
        loaded: defaultBehavior,
      },
    ]);
  });

  describe('with restricted access', () => {
    const save = () => userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    const restrict = async (answer: 'Yes' | 'No') => {
      const question = await screen.findByRole('radiogroup', { name: /^Restrict viewer access/ });
      await userEvent.click(within(question).getByRole('radio', { name: answer }));
    };
    function withDefault(trust: Partial<Behavior>) {
      return { ...sampleDistribution, behaviors: [{ ...defaultBehavior, ...trust }] };
    }
    async function savedTrust(fetchMock: ReturnType<typeof mockCloudFront>) {
      await screen.findByText('Behavior Default (*) was updated.');
      const [body] = getRequestBodies(fetchMock, 'PUT', BEHAVIORS) as Behavior[];
      return { groups: body?.trustedKeyGroupIds, signers: body?.trustedSigners };
    }
    const saved = { [`PUT ${BEHAVIORS}`]: { status: 204 } };

    it('should need a key group, and send the chosen ones', async () => {
      const fetchMock = mockCloudFront(saved);
      renderApp(`${DISTRIBUTION_PATH}/behaviors/edit`);

      await restrict('Yes');
      await save();
      expect(screen.getByText('Choose at least one key group.')).toBeInTheDocument();
      expect(screen.queryByText('Trusted authorization type')).not.toBeInTheDocument();
      await choose(userEvent.setup(), /^Trusted key groups/, /^press/);
      await userEvent.keyboard('{Escape}');
      await save();

      expect(await savedTrust(fetchMock)).toEqual({ groups: ['group-of-the-press'], signers: [] });
    });

    it('should trust nobody any more, also when signers were stored beside the groups', async () => {
      const both = { trustedKeyGroupIds: [KEY_GROUP_ID], trustedSigners: ['self'] };
      const fetchMock = mockCloudFront(saved, withDefault(both));
      renderApp(`${DISTRIBUTION_PATH}/behaviors/edit`);

      expect(await screen.findByText(/also has a trusted signer \(self\)/)).toBeInTheDocument();
      await restrict('No');
      await save();

      expect(await savedTrust(fetchMock)).toEqual({ groups: [], signers: [] });
    });

    it('should keep the signers beside other groups', async () => {
      const both = { trustedKeyGroupIds: [KEY_GROUP_ID], trustedSigners: ['self'] };
      const fetchMock = mockCloudFront(saved, withDefault(both));
      renderApp(`${DISTRIBUTION_PATH}/behaviors/edit`);

      await userEvent.click(await screen.findByRole('button', { name: 'Remove shop' }));
      await choose(userEvent.setup(), /^Trusted key groups/, /^press/);
      await userEvent.keyboard('{Escape}');
      await save();

      expect(await savedTrust(fetchMock)).toEqual({
        groups: ['group-of-the-press'],
        signers: ['self'],
      });
    });

    it('should replace a signer with key groups', async () => {
      const fetchMock = mockCloudFront(saved, withDefault({ trustedSigners: ['self'] }));
      renderApp(`${DISTRIBUTION_PATH}/behaviors/edit`);

      expect(await screen.findByRole('radio', { name: 'Trusted signer' })).toBeChecked();
      expect(screen.getByText(/every viewer gets the content/)).toBeInTheDocument();
      await userEvent.click(screen.getByRole('radio', { name: /^Trusted key groups/ }));
      await choose(userEvent.setup(), /^Trusted key groups Choose/, /^shop/);
      await userEvent.keyboard('{Escape}');
      await save();

      expect(await savedTrust(fetchMock)).toEqual({ groups: [KEY_GROUP_ID], signers: [] });
    });

    it('should name the key groups that the next save replaces', async () => {
      const changed = withDefault({ trustedKeyGroupIds: [KEY_GROUP_ID] });
      mockChangedElsewhere('/behaviors', changed);
      renderApp(`${DISTRIBUTION_PATH}/behaviors/edit`);

      await restrict('Yes');
      await choose(userEvent.setup(), /^Trusted key groups/, /^press/);
      await userEvent.keyboard('{Escape}');
      await save();

      expect(await screen.findByText('Trusted key groups: shop')).toBeInTheDocument();
    });
  });

  it('should say that smooth streaming has no effect in the emulator', async () => {
    mockCloudFront();
    renderApp(`${DISTRIBUTION_PATH}/behaviors/create`);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Additional settings' }));
    await user.click(screen.getByRole('button', { name: 'Info: Smooth streaming' }));

    expect(await screen.findByText(/keeps the setting, but it has no effect/)).toBeInTheDocument();
  });

  it('should keep the legacy cache settings and unusual methods that the user left alone', async () => {
    const stored: Behavior = { ...legacyBehavior, allowedMethods: ['HEAD'], cachedMethods: [] };
    const fetchMock = mockCloudFront(
      { [`PUT ${BEHAVIORS}`]: { status: 204 } },
      { ...sampleDistribution, behaviors: [stored, defaultBehavior] },
    );
    renderApp(`${DISTRIBUTION_PATH}/behaviors/edit?pattern=%2Fold%2F*`);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('radio', { name: 'HTTPS only' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Behavior /old/* was updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', BEHAVIORS)).toEqual([
      { ...stored, viewerProtocolPolicy: 'https-only', loaded: stored },
    ]);
  });

  it('should change the legacy cache settings', async () => {
    const fetchMock = mockCloudFront({ [`PUT ${BEHAVIORS}`]: { status: 204 } });
    renderApp(`${DISTRIBUTION_PATH}/behaviors/edit?pattern=%2Fold%2F*`);
    const user = userEvent.setup();

    const cookies = await screen.findByRole('textbox', { name: /^Cookie names/ });
    await user.type(cookies, '{Enter}size');
    await user.clear(screen.getByRole('textbox', { name: /^Maximum TTL/ }));
    await user.type(screen.getByRole('textbox', { name: /^Maximum TTL/ }), '30');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getByText('Enter a value from the minimum to the maximum TTL.')).toBeVisible();
    await user.type(screen.getByRole('textbox', { name: /^Maximum TTL/ }), '00');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(getRequestBodies(fetchMock, 'PUT', BEHAVIORS)).toHaveLength(1));
    expect(getRequestBodies(fetchMock, 'PUT', BEHAVIORS)[0]).toMatchObject({
      legacyCache: { ...legacyBehavior.legacyCache, cookieNames: ['theme', 'size'], maxTtl: 3000 },
    });
  });

  it('should check the names and the times of the legacy cache settings', async () => {
    const fetchMock = mockCloudFront({ [`PUT ${BEHAVIORS}`]: { status: 204 } });
    renderApp(`${DISTRIBUTION_PATH}/behaviors/edit?pattern=%2Fold%2F*`);
    const user = userEvent.setup();
    const cookies = await screen.findByRole('textbox', { name: /^Cookie names/ });
    const headers = screen.getByRole('textbox', { name: /^Header names/ });
    const maximum = screen.getByRole('textbox', { name: /^Maximum TTL/ });
    const enter = async (field: HTMLElement, text: string) => {
      await user.clear(field);
      await user.type(field, text);
    };

    await enter(cookies, 'theme{enter}theme');
    await enter(maximum, '9'.repeat(20));
    for (const [text, error] of [
      ['Accept: x', /^Enter only names, such as Accept-Language/],
      ['Accept{enter}accept', /^Enter each header only once/],
      ['Accept{enter}*', /^An asterisk alone is no name/],
    ] as const) {
      await enter(headers, text);
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      expect(screen.getByText(error)).toBeInTheDocument();
    }

    expect(screen.getByText('Enter each cookie only once.')).toBeInTheDocument();
    expect(screen.getByText(/^Enter a whole number of seconds up to/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', BEHAVIORS)).toEqual([]);
  });

  it('should edit the default behavior, which has no pattern to change', async () => {
    const fetchMock = mockCloudFront({ [`PUT ${BEHAVIORS}`]: { status: 204 } });
    renderApp(`${DISTRIBUTION_PATH}/behaviors/edit`);
    const user = userEvent.setup();

    expect(await screen.findByText('Default (*)')).toBeInTheDocument();
    await choose(user, /^Response headers policy/, /^SimpleCORS/);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(getRequestBodies(fetchMock, 'PUT', BEHAVIORS)).toHaveLength(1));
    expect(getRequestBodies(fetchMock, 'PUT', BEHAVIORS)[0]).toEqual({
      ...defaultBehavior,
      responseHeadersPolicyId: 'cors',
      loaded: defaultBehavior,
    });
  });

  it('should not undo a change that was made elsewhere', async () => {
    const changed = { ...defaultBehavior, isCompressed: false, originRequestPolicyId: 'other' };
    const fetchMock = mockChangedElsewhere('/behaviors', {
      ...sampleDistribution,
      behaviors: [changed],
    });
    renderApp(`${DISTRIBUTION_PATH}/behaviors/edit`);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('radio', { name: 'HTTP and HTTPS' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/^The behavior changed since/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(getRequestBodies(fetchMock, 'PUT', BEHAVIORS)).toHaveLength(2));
    expect(getRequestBodies(fetchMock, 'PUT', BEHAVIORS)[1]).toEqual({
      ...changed,
      viewerProtocolPolicy: 'allow-all',
      loaded: changed,
    });
  });
});

describe('the form of a behavior that was changed elsewhere', () => {
  const EDIT_LEGACY = `${DISTRIBUTION_PATH}/behaviors/edit?pattern=%2Fold%2F*`;

  /** Saves what `edit` does in the form of the behavior, twice when the first save is refused. */
  async function saveOver(opened: Behavior, changed: Behavior, edit: (user: UserEvent) => unknown) {
    const fetchMock = mockChangedElsewhere(
      '/behaviors',
      { ...sampleDistribution, behaviors: [changed, defaultBehavior] },
      { ...sampleDistribution, behaviors: [opened, defaultBehavior] },
    );
    renderApp(EDIT_LEGACY);
    await screen.findByRole('textbox', { name: /^Path pattern/ });
    const user = userEvent.setup();
    await edit(user);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await screen.findByText(/^The behavior changed since/);
    return async () => {
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      await waitFor(() => expect(getRequestBodies(fetchMock, 'PUT', BEHAVIORS)).toHaveLength(2));
      return getRequestBodies(fetchMock, 'PUT', BEHAVIORS)[1];
    };
  }

  it('should name every legacy cache setting that the next save replaces', async () => {
    const changed: Behavior = {
      ...legacyBehavior,
      legacyCache: {
        headers: ['Accept', 'Origin'],
        queryStrings: 'all',
        queryStringNames: [],
        cookies: 'none',
        cookieNames: [],
        minTtl: 5,
        defaultTtl: 60,
        maxTtl: 600,
      },
    };

    const saveAgain = await saveOver(legacyBehavior, changed, (user) =>
      user.type(screen.getByRole('textbox', { name: /^Maximum TTL/ }), '0'),
    );

    for (const text of [
      'Headers: Accept, Origin',
      'Query strings: All',
      'Cookies: None',
      'Minimum TTL: 5',
    ]) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
    expect(screen.queryByText(/^Default TTL: /)).not.toBeInTheDocument();
    expect(await saveAgain()).toEqual({
      ...legacyBehavior,
      legacyCache: { ...legacyBehavior.legacyCache, maxTtl: 6000 },
      loaded: changed,
    });
  });

  it('should name the methods to cache that the next save replaces', async () => {
    const methods = ['GET', 'HEAD', 'OPTIONS'];
    const opened = { ...legacyBehavior, allowedMethods: methods };

    const saveAgain = await saveOver(opened, { ...opened, cachedMethods: methods }, (user) =>
      user.click(screen.getByRole('radio', { name: /DELETE$/ })),
    );

    expect(screen.getByText('Cache HTTP methods: GET, HEAD, OPTIONS')).toBeInTheDocument();
    expect(await saveAgain()).toMatchObject({ cachedMethods: ['GET', 'HEAD'] });
  });

  describe('with legacy cache settings and an origin request policy', () => {
    const opened: Behavior = { ...legacyBehavior, originRequestPolicyId: ALL_VIEWER_EXCEPT_HOST };
    const changed: Behavior = { ...opened, originRequestPolicyId: 'other' };

    it('should name the policy that a switch to the policies replaces', async () => {
      const saveAgain = await saveOver(opened, changed, async (user) => {
        await user.click(screen.getByRole('radio', { name: /^Cache policy and origin request/ }));
        await choose(user, /^Cache policy/, /^CachingOptimized/);
      });

      expect(screen.getByText('Origin request policy: other')).toBeInTheDocument();
      expect(await saveAgain()).toMatchObject({ originRequestPolicyId: ALL_VIEWER_EXCEPT_HOST });
    });

    it('should not name the policy that a change of the legacy settings keeps', async () => {
      const saveAgain = await saveOver(opened, changed, (user) =>
        user.type(screen.getByRole('textbox', { name: /^Maximum TTL/ }), '0'),
      );

      expect(screen.queryByText(/^Origin request policy: /)).not.toBeInTheDocument();
      expect(await saveAgain()).toMatchObject({ originRequestPolicyId: 'other' });
    });
  });

  it('should keep a new policy, and name the legacy settings that took the place of the policies', async () => {
    const opened: Behavior = { ...defaultBehavior, pathPattern: '/old/*' };

    const saveAgain = await saveOver(opened, legacyBehavior, (user) =>
      choose(user, /^Origin request policy/, /^AllViewerExceptHostHeader/),
    );

    expect(
      screen.getByText('Cache key and origin requests: Legacy cache settings'),
    ).toBeInTheDocument();
    expect(screen.getByText('Headers: Accept-Language')).toBeInTheDocument();
    expect(await saveAgain()).toMatchObject({
      targetOriginId: legacyBehavior.targetOriginId,
      cachePolicyId: opened.cachePolicyId,
      originRequestPolicyId: ALL_VIEWER_EXCEPT_HOST,
      legacyCache: null,
    });
  });
});

describe('the Behaviors tab', () => {
  it('should link a behavior and its origin or origin group to their forms', async () => {
    const grouped = { ...legacyBehavior, targetOriginId: 'both' };
    mockCloudFront({}, { ...sampleDistribution, behaviors: [grouped, defaultBehavior] });
    renderApp(`${DISTRIBUTION_PATH}?tab=behaviors`);

    for (const [name, path] of [
      ['/old/*', 'behaviors/edit?pattern=%2Fold%2F*'],
      ['Default (*)', 'behaviors/edit'],
      ['both', 'origin-groups/edit?group=both'],
      ['site', 'origins/edit?origin=site'],
    ]) {
      expect(await screen.findByRole('link', { name })).toHaveAttribute(
        'href',
        `${DISTRIBUTION_PATH}/${path}`,
      );
    }
    expect(await screen.findByText('Managed-CachingOptimized')).toBeInTheDocument();
  });

  it('should save a new order', async () => {
    const fetchMock = mockCloudFront({ [`PUT ${ORDER}`]: { status: 204 } });
    const user = await openTab();
    expect(shownPatterns()).toEqual(['/old/*', '/images/*', 'Default (*)']);

    await user.click(screen.getByRole('radio', { name: 'Select /images/*' }));
    await user.click(screen.getByRole('button', { name: 'Move up' }));
    expect(shownPatterns()).toEqual(['/images/*', '/old/*', 'Default (*)']);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('The order of the behaviors was saved.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', ORDER)).toEqual([
      { pathPatterns: ['/images/*', '/old/*'], loaded: ['/old/*', '/images/*'] },
    ]);
  });

  it('should move a behavior past the tenth row and keep it selected', async () => {
    const patterns = Array.from({ length: 12 }, (_unused, place) => `/part-${place}/*`);
    const behaviors = patterns.map((pathPattern) => ({ ...defaultBehavior, pathPattern }));
    const fetchMock = mockCloudFront(
      { [`PUT ${ORDER}`]: { status: 204 } },
      { ...sampleDistribution, behaviors: [...behaviors, defaultBehavior] },
    );
    const user = userEvent.setup();
    renderApp(`${DISTRIBUTION_PATH}?tab=behaviors`);

    await user.click(await screen.findByRole('radio', { name: 'Select /part-9/*' }));
    await user.click(screen.getByRole('button', { name: 'Move down' }));
    expect(screen.getByRole('radio', { name: 'Select /part-9/*' })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Move down' }));
    expect(shownPatterns().slice(9)).toEqual([
      '/part-10/*',
      '/part-11/*',
      '/part-9/*',
      'Default (*)',
    ]);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PUT', ORDER)).toEqual([
        {
          pathPatterns: [...patterns.slice(0, 9), '/part-10/*', '/part-11/*', '/part-9/*'],
          loaded: patterns,
        },
      ]),
    );
  });

  it('should find behaviors by the name of their policy', async () => {
    mockCloudFront();
    const user = await openTab();
    await screen.findAllByText('Managed-CachingOptimized');

    await user.type(screen.getByRole('searchbox', { name: 'Find behaviors' }), 'optimized');
    expect(shownPatterns()).not.toContain('/old/*');
    await user.type(screen.getByRole('searchbox', { name: 'Find behaviors' }), '-x');
    await user.click(screen.getByRole('button', { name: 'Clear filter' }));

    expect(shownPatterns()).toEqual(['/old/*', '/images/*', 'Default (*)']);
  });

  describe('when the behaviors change elsewhere', () => {
    const patternsOf = (behaviors: readonly Behavior[]) =>
      behaviors.flatMap(({ pathPattern }) => pathPattern ?? []);
    const news = { ...defaultBehavior, pathPattern: '/new/*' };
    const old = legacyBehavior;
    const images = { ...defaultBehavior, pathPattern: '/images/*' };

    /** The API with the stored behaviors, which refuses an order that was made from another one. */
    function mockStoredOrder() {
      let stored: Behavior[] = [old, images, defaultBehavior];
      const fetchMock = mockCloudFront({
        [DISTRIBUTION_API]: () => ({
          body: { distribution: { ...sampleDistribution, behaviors: stored } },
        }),
        [`PUT ${ORDER}`]: ({ body }) => {
          const { loaded } = body as { loaded: string[] };
          return loaded.join() === patternsOf(stored).join()
            ? { status: 204 }
            : { status: 409, body: errorBody('ChangedSinceOpened', 'The order was changed.') };
        },
        [`DELETE ${BEHAVIORS}?pathPattern=${encodeURIComponent('/old/*')}`]: () => {
          stored = stored.filter((behavior) => behavior !== old);
          return { status: 204 };
        },
      });
      return {
        changeElsewhere: (behaviors: Behavior[]) => {
          stored = behaviors;
        },
        sent: () => getRequestBodies(fetchMock, 'PUT', ORDER),
      };
    }

    async function move(user: UserEvent, pattern: string, direction: 'up' | 'down') {
      await user.click(screen.getByRole('radio', { name: `Select ${pattern}` }));
      await user.click(screen.getByRole('button', { name: `Move ${direction}` }));
    }

    it('should not replace an order that a refresh brought in while the user moved rows', async () => {
      const { changeElsewhere, sent } = mockStoredOrder();
      const user = await openTab();

      await move(user, '/images/*', 'up');
      changeElsewhere([old, images, news, defaultBehavior]);
      await user.click(screen.getByRole('button', { name: 'Refresh behaviors' }));
      expect(await screen.findByRole('rowheader', { name: '/new/*' })).toBeInTheDocument();
      await move(user, '/new/*', 'up');
      await user.click(screen.getByRole('button', { name: 'Save' }));

      const title = 'The order of the behaviors changed since you opened this page';
      expect(await screen.findByText(title)).toBeInTheDocument();
      expect(sent()).toEqual([
        { pathPatterns: ['/images/*', '/new/*', '/old/*'], loaded: ['/old/*', '/images/*'] },
      ]);
    });

    it('should show the stored order after a refused save, and replace it with the next one', async () => {
      const { changeElsewhere, sent } = mockStoredOrder();
      const user = await openTab();

      await move(user, '/images/*', 'up');
      changeElsewhere([news, old, images, defaultBehavior]);
      await user.click(screen.getByRole('button', { name: 'Save' }));
      expect(await screen.findByText('/new/*, /old/*, /images/*')).toBeInTheDocument();
      expect(shownPatterns()).toEqual(['/images/*', '/old/*', '/new/*', 'Default (*)']);
      await user.click(screen.getByRole('button', { name: 'Save' }));

      expect(await screen.findByText('The order of the behaviors was saved.')).toBeInTheDocument();
      expect(sent()[1]).toEqual({
        pathPatterns: ['/images/*', '/old/*', '/new/*'],
        loaded: ['/new/*', '/old/*', '/images/*'],
      });
      expect(screen.queryByText('/new/*, /old/*, /images/*')).not.toBeInTheDocument();
    });

    it('should take the same order that was stored elsewhere as saved', async () => {
      const { changeElsewhere, sent } = mockStoredOrder();
      const user = await openTab();

      await move(user, '/images/*', 'up');
      changeElsewhere([images, old, defaultBehavior]);
      await user.click(screen.getByRole('button', { name: 'Save' }));

      expect(await screen.findByText('The order of the behaviors was saved.')).toBeInTheDocument();
      expect(screen.queryByText(/^The order of the behaviors changed/)).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
      expect(sent()).toHaveLength(1);
    });

    it('should take the stored order after a refused save', async () => {
      const { changeElsewhere, sent } = mockStoredOrder();
      const user = await openTab();

      await move(user, '/images/*', 'up');
      changeElsewhere([news, old, images, defaultBehavior]);
      await user.click(screen.getByRole('button', { name: 'Save' }));
      await user.click(await screen.findByRole('button', { name: 'Use the stored order' }));

      expect(shownPatterns()).toEqual(['/new/*', '/old/*', '/images/*', 'Default (*)']);
      expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
      expect(sent()).toHaveLength(1);
    });

    it('should save the new order after the user deleted a behavior', async () => {
      const { changeElsewhere, sent } = mockStoredOrder();
      changeElsewhere([old, news, images, defaultBehavior]);
      const user = await openTab();

      await move(user, '/images/*', 'up');
      await user.click(screen.getByRole('radio', { name: 'Select /old/*' }));
      await user.click(screen.getAllByRole('button', { name: 'Delete' }).at(-1)!);
      await user.type(within(screen.getByRole('dialog')).getByRole('textbox'), 'delete');
      await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
      expect(await screen.findByText('Behavior /old/* was deleted.')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Save' }));

      expect(await screen.findByText('The order of the behaviors was saved.')).toBeInTheDocument();
      expect(sent()).toEqual([
        { pathPatterns: ['/images/*', '/new/*'], loaded: ['/new/*', '/images/*'] },
      ]);
    });
  });

  it('should ask before a tab or a button loses the new order', async () => {
    mockCloudFront();
    const user = await openTab();
    await user.click(screen.getByRole('radio', { name: 'Select /old/*' }));
    await user.click(screen.getByRole('button', { name: 'Move down' }));

    await user.click(screen.getByRole('tab', { name: 'General' }));
    const question = screen.getByRole('dialog', { name: /^Leave without saving/ });
    await user.click(within(question).getByRole('button', { name: 'Cancel' }));
    expect(shownPatterns()).toEqual(['/images/*', '/old/*', 'Default (*)']);
    await user.click(screen.getByRole('button', { name: 'Create behavior' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Leave' }));

    expect(await screen.findByRole('textbox', { name: /^Path pattern/ })).toBeInTheDocument();
  });

  it.each([
    ['the side navigation', 'Origin access', 'Origin access'],
    ['the breadcrumbs', 'Distributions', /^Distributions/],
    ['a row', '/old/*', 'Edit behavior'],
  ])('should ask before a link in %s loses the new order', async (_place, name, heading) => {
    mockCloudFront();
    const user = await openTab();
    await user.click(screen.getByRole('radio', { name: 'Select /old/*' }));
    await user.click(screen.getByRole('button', { name: 'Move down' }));

    await user.click(screen.getAllByRole('link', { name })[0]!);
    const question = screen.getByRole('dialog', { name: /^Leave without saving/ });
    await user.click(within(question).getByRole('button', { name: 'Cancel' }));
    expect(shownPatterns()).toEqual(['/images/*', '/old/*', 'Default (*)']);
    await user.click(screen.getAllByRole('link', { name })[0]!);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Leave' }));

    expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument();
  });

  it('should close the question when the save that was under way is done', async () => {
    let finishSave: () => void = () => undefined;
    const saved = new Promise<void>((resolve) => {
      finishSave = resolve;
    });
    mockCloudFront({
      [`PUT ${ORDER}`]: async () => {
        await saved;
        return { status: 204 };
      },
    });
    const user = await openTab();
    await user.click(screen.getByRole('radio', { name: 'Select /old/*' }));
    await user.click(screen.getByRole('button', { name: 'Move down' }));

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await user.click(screen.getByRole('link', { name: 'Origin access' }));
    expect(screen.getByRole('dialog', { name: /^Leave without saving/ })).toBeInTheDocument();
    finishSave();

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('tab', { name: 'Behaviors' })).toBeInTheDocument();
  });

  it('should let the browser ask before a reload only while an order is not saved', async () => {
    mockCloudFront();
    const user = await openTab();
    const isHeld = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
    expect(isHeld()).toBe(false);

    await user.click(screen.getByRole('radio', { name: 'Select /old/*' }));
    await user.click(screen.getByRole('button', { name: 'Move down' }));
    expect(isHeld()).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Move up' }));

    expect(isHeld()).toBe(false);
  });

  it('should move and delete every behavior but the default one', async () => {
    const pattern = encodeURIComponent('/old/*');
    const fetchMock = mockCloudFront({
      [`DELETE ${BEHAVIORS}?pathPattern=${pattern}`]: { status: 204 },
    });
    const user = await openTab();

    await user.click(screen.getByRole('radio', { name: 'Select Default (*)' }));
    expect(screen.getByRole('button', { name: 'Move up' })).toBeDisabled();
    expect(screen.getByText("The default behavior can't be deleted.")).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Select /old/*' }));
    await user.click(screen.getAllByRole('button', { name: 'Delete' }).at(-1)!);
    await user.type(within(screen.getByRole('dialog')).getByRole('textbox'), 'delete');
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('Behavior /old/* was deleted.')).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'DELETE', `${BEHAVIORS}?pathPattern=${pattern}`),
    ).toHaveLength(1);
  });
});
