import { screen, waitFor } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, renderApp } from '../../../test/test-utils';
import {
  DISTRIBUTION_API,
  DISTRIBUTION_ID,
  DISTRIBUTION_PATH,
  KEY_GROUP_ID,
  mockCloudFront,
  sampleDistribution,
  sampleKeyGroups,
} from '../cloudfront-test-data';
import type { DistributionDetail, LogDelivery, PublicKey } from '../cloudfront-types';

const API = '/api/cloudfront';
const KEY_GROUP_API = `${API}/key-groups/${KEY_GROUP_ID}`;
const POLICY_API = `${API}/cache-policies/own-cache`;
const DELIVERIES_API = `${DISTRIBUTION_API}/log-deliveries`;
const CHANGED = 'It changed since you opened this page. Nothing was saved.';
const HAS_ALERT = /changed since you opened this page$/;

/** With the first bytes and the length of a real key, and no key in it. */
const PEM = [
  '-----BEGIN PUBLIC KEY-----',
  'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA'.padEnd(392, 'A'),
  '-----END PUBLIC KEY-----',
].join('\n');
const publicKey: PublicKey = {
  id: 'KRSA',
  name: 'visitors',
  description: '',
  encodedKey: PEM,
  createdAt: null,
};
const delivery: LogDelivery = {
  id: 'd1',
  kind: 'S3',
  destinationArn: 'arn:aws:s3:::shop-logs/site',
  outputFormat: 'json',
  foreignDestinationName: null,
  fields: ['date', 'time'],
  fieldDelimiter: '',
  suffixPath: '',
  isHiveCompatible: false,
};
const cachePolicy = {
  id: 'own-cache',
  isManaged: false,
  lastModifiedAt: null,
  usedBy: [],
  settings: {
    name: 'shop-cache',
    description: '',
    minTtl: 1,
    defaultTtl: 60,
    maxTtl: 600,
    headers: { behavior: 'none', names: [] },
    queryStrings: { behavior: 'none', names: [] },
    cookies: { behavior: 'none', names: [] },
    supportsGzip: true,
    supportsBrotli: true,
  },
};

const ROUTES: Record<string, { body: unknown }> = {
  [`${API}/public-keys`]: { body: { publicKeys: [publicKey] } },
  [KEY_GROUP_API]: { body: { keyGroup: { ...sampleKeyGroups[0], usedBy: [] } } },
  [POLICY_API]: { body: { cachePolicy } },
  [DELIVERIES_API]: { body: { logDeliveries: [delivery] } },
};

const type = async (user: UserEvent, name: RegExp, text: string) => {
  await user.click(await screen.findByRole('textbox', { name }));
  await user.paste(text);
};
const choose = async (user: UserEvent, name: RegExp, option: RegExp) => {
  await user.click(await screen.findByRole('button', { name }));
  await user.click(await screen.findByRole('option', { name: option }));
};
const press = (user: UserEvent, name: string) => user.click(screen.getByRole('button', { name }));
const tick = async (user: UserEvent, role: 'checkbox' | 'radio', name: RegExp) =>
  user.click(await screen.findByRole(role, { name }));

type Fill = (user: UserEvent) => Promise<void>;

describe('a new resource that somebody else created meanwhile', () => {
  const forms: [label: string, path: string, api: string, button: string, fill: Fill][] = [
    [
      'origin',
      `${DISTRIBUTION_PATH}/origins/create`,
      `${DISTRIBUTION_API}/origins`,
      'Create origin',
      async (user) => {
        await user.click(await screen.findByRole('combobox', { name: /^Origin domain/ }));
        await user.paste('api.example.com');
      },
    ],
    [
      'origin group',
      `${DISTRIBUTION_PATH}/origin-groups/create`,
      `${DISTRIBUTION_API}/origin-groups`,
      'Create origin group',
      async (user) => {
        await type(user, /^Name/, 'second');
        await choose(user, /^Primary origin/, /^site/);
        await choose(user, /^Secondary origin/, /^shop\/api/);
        await tick(user, 'checkbox', /503/);
      },
    ],
    [
      'behavior',
      `${DISTRIBUTION_PATH}/behaviors/create`,
      `${DISTRIBUTION_API}/behaviors`,
      'Create behavior',
      async (user) => {
        await type(user, /^Path pattern/, '/api/*');
        await choose(user, /^Origin and origin groups/, /^both/);
      },
    ],
    [
      'custom error response',
      `${DISTRIBUTION_PATH}/errors/create`,
      `${DISTRIBUTION_API}/error-responses`,
      'Create custom error response',
      (user) => choose(user, /^HTTP error code/, /^403/),
    ],
    [
      'log destination',
      `${DISTRIBUTION_PATH}/logging/create`,
      DELIVERIES_API,
      'Add destination',
      (user) => choose(user, /^Destination/, /^shop-site/),
    ],
    [
      'cache policy',
      '/cloudfront/policies/cache/create',
      `${API}/cache-policies`,
      'Create',
      (user) => type(user, /^Name/, 'new'),
    ],
    [
      'public key',
      '/cloudfront/public-keys/create',
      `${API}/public-keys`,
      'Create public key',
      async (user) => {
        await type(user, /^Name/, 'new');
        await type(user, /^Key/, PEM);
      },
    ],
    [
      'key group',
      '/cloudfront/key-groups/create',
      `${API}/key-groups`,
      'Create key group',
      async (user) => {
        await type(user, /^Name/, 'new');
        await choose(user, /^Public keys/, /^visitors/);
        await user.keyboard('{Escape}');
      },
    ],
  ];

  it.each(forms)(
    'should be refused with the reason: %s',
    async (label, path, api, button, fill) => {
      const reasons: [code: string, message: string][] = [
        ['AlreadyExists', 'There is one with this name.'],
        // When others saved in the same moment, again and again
        ['ChangedSinceOpened', CHANGED],
      ];
      const answers = [...reasons];
      const fetchMock = mockCloudFront({
        ...ROUTES,
        [`POST ${api}`]: () => ({ status: 409, body: errorBody(...answers.shift()!) }),
      });
      const user = userEvent.setup();
      renderApp(path);
      await fill(user);

      for (const [, message] of reasons) {
        await press(user, button);
        expect(await screen.findByText(message)).toBeInTheDocument();
        expect(screen.getByText(`Failed to create ${label}`)).toBeInTheDocument();
        expect(screen.queryByText(HAS_ALERT)).not.toBeInTheDocument();
      }
      const [first, second] = getRequestBodies(fetchMock, 'POST', api);
      expect(second).toEqual(first);
    },
  );
});

describe('an edited part that somebody else deleted meanwhile', () => {
  const without = (part: Partial<DistributionDetail>) => ({
    [DISTRIBUTION_API]: { body: { distribution: { ...sampleDistribution, ...part } } },
  });
  const parts: [
    label: string,
    path: string,
    api: string,
    fill: Fill,
    changed: Record<string, { body: unknown }>,
  ][] = [
    [
      'origin',
      `${DISTRIBUTION_PATH}/origins/edit?origin=site`,
      `PUT ${DISTRIBUTION_API}/origins`,
      (user) => type(user, /^Origin path/, '/new'),
      without({ origins: sampleDistribution.origins.slice(1) }),
    ],
    [
      'origin group',
      `${DISTRIBUTION_PATH}/origin-groups/edit?group=both`,
      `PUT ${DISTRIBUTION_API}/origin-groups`,
      (user) => tick(user, 'checkbox', /504/),
      without({ originGroups: [] }),
    ],
    [
      'behavior',
      `${DISTRIBUTION_PATH}/behaviors/edit?pattern=%2Fimages%2F*`,
      `PUT ${DISTRIBUTION_API}/behaviors`,
      (user) => tick(user, 'radio', /^HTTPS only/),
      without({ behaviors: sampleDistribution.behaviors.slice(2) }),
    ],
    [
      'custom error response',
      `${DISTRIBUTION_PATH}/errors/404/edit`,
      `PUT ${DISTRIBUTION_API}/error-responses`,
      (user) => type(user, /^Error caching/, '0'),
      without({ errorResponses: [] }),
    ],
    [
      'log destination',
      `${DISTRIBUTION_PATH}/logging/d1/edit`,
      `PUT ${DELIVERIES_API}/d1`,
      (user) => type(user, /^Partitioning/, '{{yyyy}'),
      { [DELIVERIES_API]: { body: { logDeliveries: [] } } },
    ],
  ];

  it.each(parts)('should not be offered to be saved over: %s', async (...form) => {
    const [label, path, save, fill, changed] = form;
    let saves = 0;
    const [[read, answer]] = Object.entries(changed) as [[string, { body: unknown }]];
    const stored = ROUTES[read] ?? { body: { distribution: sampleDistribution } };
    mockCloudFront({
      ...ROUTES,
      [read]: () => (saves > 0 ? answer : stored),
      [save]: () => {
        saves += 1;
        return saves === 1
          ? { status: 409, body: errorBody('ChangedSinceOpened', CHANGED) }
          : { status: 404, body: errorBody('NoSuchPart', 'It does not exist.') };
      },
    });
    const user = userEvent.setup();
    renderApp(path);
    await fill(user);

    for (const message of [CHANGED, 'It does not exist.']) {
      await press(user, 'Save changes');
      expect(await screen.findByText(message)).toBeInTheDocument();
      expect(screen.getByText(`Failed to update ${label}`)).toBeInTheDocument();
      expect(screen.queryByText(HAS_ALERT)).not.toBeInTheDocument();
    }
  });
});

describe('an edited part that somebody else changed and then deleted', () => {
  it('should be said to be gone, and not to be saved over', async () => {
    const [origin, ...others] = sampleDistribution.origins;
    const missing = 'The origin site does not exist.';
    let origins = sampleDistribution.origins;
    mockCloudFront({
      [DISTRIBUTION_API]: () => ({ body: { distribution: { ...sampleDistribution, origins } } }),
      [`PUT ${DISTRIBUTION_API}/origins`]: () => {
        if (origins === others) return { status: 404, body: errorBody('NoSuchPart', missing) };
        origins = [{ ...origin!, path: '/theirs' }, ...others];
        return { status: 409, body: errorBody('ChangedSinceOpened', CHANGED) };
      },
    });
    const user = userEvent.setup();
    renderApp(`${DISTRIBUTION_PATH}/origins/edit?origin=site`);
    await type(user, /^Origin path/, '/new');
    await press(user, 'Save changes');
    expect(await screen.findByText(/^Origin path: \/theirs/)).toBeInTheDocument();
    origins = others;

    await press(user, 'Save changes');

    expect(await screen.findByText(missing)).toBeInTheDocument();
    expect(screen.queryByText(HAS_ALERT)).not.toBeInTheDocument();
    expect(screen.queryByText(/Saving again/)).not.toBeInTheDocument();
  });
});

describe('an edited resource that somebody else deleted meanwhile', () => {
  const distributionGone = `The distribution ${DISTRIBUTION_ID} does not exist.`;
  const forms: [
    label: string,
    path: string,
    read: string,
    save: string,
    fill: Fill,
    message: string,
  ][] = [
    [
      'cache policy',
      '/cloudfront/policies/cache/own-cache/edit',
      POLICY_API,
      `PUT ${POLICY_API}`,
      (user) => tick(user, 'checkbox', /^Brotli/),
      'The cache policy own-cache does not exist.',
    ],
    [
      'key group',
      `/cloudfront/key-groups/${KEY_GROUP_ID}/edit`,
      KEY_GROUP_API,
      `PUT ${KEY_GROUP_API}`,
      (user) => type(user, /^Name/, '-new'),
      `The key group ${KEY_GROUP_ID} does not exist.`,
    ],
    [
      'settings',
      `${DISTRIBUTION_PATH}/edit`,
      DISTRIBUTION_API,
      `PUT ${DISTRIBUTION_API}/settings`,
      (user) => type(user, /^Description/, ' new'),
      distributionGone,
    ],
    [
      'web ACL',
      `${DISTRIBUTION_PATH}/security/edit`,
      DISTRIBUTION_API,
      `PUT ${DISTRIBUTION_API}/web-acl`,
      (user) => tick(user, 'radio', /^Enable security protections/),
      distributionGone,
    ],
    [
      'countries',
      `${DISTRIBUTION_PATH}/restrictions/edit`,
      DISTRIBUTION_API,
      `PUT ${DISTRIBUTION_API}/geo-restriction`,
      async (user) => {
        await tick(user, 'radio', /^Block list/);
        await choose(user, /^Countries/, /^France/);
        await user.keyboard('{Escape}');
      },
      distributionGone,
    ],
    [
      'legacy log destination',
      `${DISTRIBUTION_PATH}/logging/legacy`,
      DISTRIBUTION_API,
      `PUT ${DISTRIBUTION_API}/legacy-logging`,
      (user) => choose(user, /^S3 bucket/, /^shop-site/),
      distributionGone,
    ],
  ];

  it.each(forms)(
    'should be said to be gone: %s',
    async (_label, path, read, save, fill, message) => {
      let isGone = false;
      const missing = { status: 404, body: errorBody('NoSuchResource', 'Not there.') };
      const stored = ROUTES[read] ?? { body: { distribution: sampleDistribution } };
      mockCloudFront({
        ...ROUTES,
        [read]: () => (isGone ? missing : stored),
        [save]: () => {
          isGone = true;
          return missing;
        },
      });
      const user = userEvent.setup();
      renderApp(path);
      await fill(user);

      const submit = screen.getByRole('button', { name: /^(Save changes|Add destination)$/ });
      await user.click(submit);

      expect(await screen.findByText(message)).toBeInTheDocument();
      await waitFor(() => expect(submit).not.toBeInTheDocument());
    },
  );
});
