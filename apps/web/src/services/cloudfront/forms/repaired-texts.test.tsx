import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, renderApp } from '../../../test/test-utils';
import {
  ACCESS_CONTROL_ID,
  DISTRIBUTION_API,
  DISTRIBUTION_PATH,
  mockCloudFront,
  sampleControl,
  sampleDistribution,
} from '../cloudfront-test-data';
import type { Behavior, OriginRequestPolicySettings } from '../cloudfront-types';

const REQUEST_POLICY_API = '/api/cloudfront/origin-request-policies/own';
const CONTROL_API = `/api/cloudfront/origin-access-controls/${ACCESS_CONTROL_ID}`;

const [origin, ...otherOrigins] = sampleDistribution.origins;
const [legacyBehavior, ...otherBehaviors] = sampleDistribution.behaviors;

const brokenOrigin = {
  ...origin!,
  path: '/site\n',
  customHeaders: [{ name: 'X-Shop\n', value: 'open' }],
};
const brokenBehavior: Behavior = {
  ...legacyBehavior!,
  pathPattern: '/old/*\n',
  legacyCache: {
    ...legacyBehavior!.legacyCache!,
    headers: ['Accept-Language\n', 'X-Shop'],
  },
};
const { id: controlId, ...controlSettings } = sampleControl;
const brokenControl = { ...controlSettings, name: 'shop-control\n' };
const requestPolicy: OriginRequestPolicySettings = {
  name: 'shop-request',
  description: '',
  headers: { behavior: 'none', names: [] },
  queryStrings: { behavior: 'whitelist', names: ['page\n'] },
  cookies: { behavior: 'none', names: [] },
};

interface RepairedForm {
  path: string;
  isDialog?: boolean;
  /** Answers with the stored setting, which has a line break too many. */
  read: [path: string, body: unknown];
  save: string;
  fields: [name: RegExp, repaired: string][];
  sent: object;
}

const distributionWith = (part: object): RepairedForm['read'] => [
  DISTRIBUTION_API,
  { distribution: { ...sampleDistribution, ...part } },
];

const forms: [label: string, form: RepairedForm][] = [
  [
    'origin',
    {
      path: `${DISTRIBUTION_PATH}/origins/edit?origin=site`,
      read: distributionWith({ origins: [brokenOrigin, ...otherOrigins] }),
      save: `${DISTRIBUTION_API}/origins`,
      fields: [
        [/^Origin path/, '/site'],
        [/^Header name 1/, 'X-Shop'],
      ],
      sent: {
        ...brokenOrigin,
        path: '/site',
        customHeaders: [{ name: 'X-Shop', value: 'open' }],
        loaded: brokenOrigin,
      },
    },
  ],
  [
    'behavior',
    {
      path: `${DISTRIBUTION_PATH}/behaviors/edit?pattern=${encodeURIComponent(brokenBehavior.pathPattern ?? '')}`,
      read: distributionWith({ behaviors: [brokenBehavior, ...otherBehaviors] }),
      save: `${DISTRIBUTION_API}/behaviors`,
      fields: [
        [/^Path pattern/, '/old/*'],
        [/^Header names/, 'Accept-Language\nX-Shop'],
      ],
      sent: {
        ...brokenBehavior,
        pathPattern: '/old/*',
        legacyCache: {
          ...brokenBehavior.legacyCache,
          headers: ['Accept-Language', 'X-Shop'],
        },
        loaded: brokenBehavior,
      },
    },
  ],
  [
    'origin request policy',
    {
      path: '/cloudfront/policies/origin-request/own/edit',
      read: [
        REQUEST_POLICY_API,
        {
          originRequestPolicy: {
            id: 'own',
            isManaged: false,
            lastModifiedAt: null,
            usedBy: [],
            settings: requestPolicy,
          },
        },
      ],
      save: REQUEST_POLICY_API,
      fields: [[/^Query string names/, 'page']],
      sent: {
        ...requestPolicy,
        queryStrings: { behavior: 'whitelist', names: ['page'] },
        loaded: requestPolicy,
      },
    },
  ],
  [
    'origin access control',
    {
      path: `/cloudfront/origin-access/${controlId}`,
      isDialog: true,
      read: [CONTROL_API, { originAccessControl: { id: controlId, ...brokenControl, usedBy: [] } }],
      save: CONTROL_API,
      fields: [[/^Name/, 'shop-control']],
      sent: { ...brokenControl, name: 'shop-control', loaded: brokenControl },
    },
  ],
];

describe('a stored text with a line break that the form would leave out', () => {
  it.each(forms)('should be repaired: %s', async (_label, form) => {
    const [read, body] = form.read;
    const fetchMock = mockCloudFront({ [read]: { body }, [`PUT ${form.save}`]: { status: 204 } });
    const user = userEvent.setup();
    renderApp(form.path);
    if (form.isDialog) await user.click(await screen.findByRole('button', { name: 'Edit' }));

    for (const [name, repaired] of form.fields) {
      const field = await screen.findByRole('textbox', { name });
      await user.clear(field);
      await user.click(field);
      await user.paste(repaired);
    }
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText(/ was updated\.$/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', form.save)).toEqual([form.sent]);
  });
});
