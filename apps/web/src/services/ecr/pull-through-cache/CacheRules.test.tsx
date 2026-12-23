import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { registryInfo } from '../ecr-test-data';
import type { CacheRule } from './cache-rules-queries';

const PAGE_PATH = '/ecr/private-registry/features-settings/pull-through-cache';
const RULES_URL = '/api/ecr/registry/cache-rules';
const HUB_URL = `${RULES_URL}/hub`;
const SECRET_PREFIX = 'arn:aws:secretsmanager:us-east-1:000000000000:secret:';
const HUB_SECRET_ARN = `${SECRET_PREFIX}ecr-pullthroughcache/hub-AbCdEf`;
const NEW_SECRET_ARN = `${SECRET_PREFIX}ecr-pullthroughcache/new-AbCdEf`;

const TAKEN = {
  [`POST ${RULES_URL}`]: {
    status: 409,
    body: errorBody('PullThroughCacheRuleAlreadyExistsException', 'The rule exists.'),
  },
};

const publicRule: CacheRule = {
  cachePrefix: 'ecr-public',
  upstreamUrl: 'public.ecr.aws',
  upstreamPrefix: 'ROOT',
  credentialArn: null,
  createdAt: '2026-12-23T10:00:00.000Z',
};
const hubRule: CacheRule = {
  ...publicRule,
  cachePrefix: 'hub',
  upstreamUrl: 'registry-1.docker.io',
  upstreamPrefix: 'library',
  credentialArn: HUB_SECRET_ARN,
};

function secret(name: string) {
  return { name, arn: `${SECRET_PREFIX}${name}-AbCdEf`, tags: {} };
}

function mockRules(extra: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    '/api/ecr/registry': { body: { registry: registryInfo } },
    '/api/secretsmanager/secrets': {
      body: {
        secrets: [
          secret('ecr-pullthroughcache/hub'),
          secret('ecr-pullthroughcache/new'),
          secret('database'),
        ],
      },
    },
    [RULES_URL]: { body: { cacheRules: [publicRule, hubRule] } },
    [`POST ${RULES_URL}`]: { status: 201, body: { cacheRule: hubRule } },
    [`PATCH ${HUB_URL}`]: { status: 204 },
    [`DELETE ${HUB_URL}`]: { status: 204 },
    ...extra,
  });
}

describe('pull through cache rules', () => {
  it('should list the rules with their registry and secret', async () => {
    // Arrange
    mockRules();

    // Act
    renderApp(PAGE_PATH);

    // Assert
    const row = (await screen.findByText('Docker Hub (registry-1.docker.io)')).closest('tr')!;
    expect(within(row).getByText('library')).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: 'ecr-pullthroughcache/hub' })).toHaveAttribute(
      'href',
      '/secretsmanager/secret/ecr-pullthroughcache%2Fhub',
    );
    expect(screen.getByText('All')).toBeInTheDocument();
  });

  it('should say why a rule is not valid', async () => {
    // Arrange
    const user = userEvent.setup();
    mockRules({
      [`POST ${HUB_URL}/validate`]: {
        body: { validation: { isValid: false, failureReason: 'The credentials were refused.' } },
      },
    });
    renderApp(PAGE_PATH);

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Select hub' }));
    await user.click(screen.getByRole('button', { name: 'Validate' }));

    // Assert
    expect(await screen.findByText('Cache rule hub is not valid')).toBeInTheDocument();
    expect(screen.getByText('The credentials were refused.')).toBeInTheDocument();
  });

  it('should change the secret of a rule, and offer it only for a rule that has one', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockRules();
    renderApp(PAGE_PATH);
    await user.click(await screen.findByRole('radio', { name: 'Select ecr-public' }));
    expect(screen.getByRole('button', { name: 'Edit credentials' })).toBeDisabled();

    // Act
    await user.click(screen.getByRole('radio', { name: 'Select hub' }));
    await user.click(screen.getByRole('button', { name: 'Edit credentials' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit credentials of hub' });
    await user.click(within(dialog).getByRole('button', { name: /^AWS secret/ }));
    expect(screen.queryByRole('option', { name: 'database' })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: 'ecr-pullthroughcache/new' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText('Successfully updated the credentials of cache rule hub.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', HUB_URL)).toEqual([
      { credentialArn: NEW_SECRET_ARN },
    ]);
  });

  it('should delete a rule', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockRules();
    renderApp(PAGE_PATH);
    await user.click(await screen.findByRole('radio', { name: 'Select hub' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete cache rule' });
    await user.type(within(dialog).getByPlaceholderText('delete'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Cache rule hub was deleted.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', HUB_URL)).toHaveLength(1);
  });

  it('should add a rule for Docker Hub with its secret', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockRules();
    renderApp(`${PAGE_PATH}/create`);
    await user.click(await screen.findByRole('button', { name: /^Upstream registry/ }));
    await user.click(await screen.findByRole('option', { name: /Docker Hub/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Add rule' }));
    expect(await screen.findByText('Choose a secret.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^AWS secret/ }));
    await user.click(await screen.findByRole('option', { name: 'ecr-pullthroughcache/hub' }));
    await user.click(screen.getByRole('button', { name: 'Add rule' }));

    // Assert
    expect(await screen.findByText('Successfully added cache rule hub.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', RULES_URL)).toEqual([
      {
        cachePrefix: 'docker-hub',
        upstreamUrl: 'registry-1.docker.io',
        upstreamPrefix: 'ROOT',
        credentialArn: HUB_SECRET_ARN,
      },
    ]);
  });

  it('should show in a flash that the rule without a prefix exists, as it has no field', async () => {
    // Arrange
    const user = userEvent.setup();
    mockRules(TAKEN);
    renderApp(`${PAGE_PATH}/create`);
    await user.click(await screen.findByRole('radio', { name: /^No prefix/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Add rule' }));

    // Assert
    expect(await screen.findByText('Failed to add cache rule')).toBeInTheDocument();
    expect(screen.getByText('The rule exists.')).toBeInTheDocument();
  });

  it('should show a taken prefix on its field', async () => {
    // Arrange
    const user = userEvent.setup();
    mockRules(TAKEN);
    renderApp(`${PAGE_PATH}/create`);
    const prefix = await screen.findByRole('textbox', { name: 'Cache repository prefix' });
    expect(await screen.findByText('127.0.0.1:9297/ecr-public/<repository>:<tag>')).toBeVisible();

    // Act
    await user.click(screen.getByRole('button', { name: 'Add rule' }));

    // Assert
    expect(
      await screen.findByText('A rule with this cache namespace already exists.'),
    ).toBeInTheDocument();
    await waitFor(() => expect(prefix).toHaveFocus());
    await user.type(prefix, '2');
    expect(
      screen.queryByText('A rule with this cache namespace already exists.'),
    ).not.toBeInTheDocument();
  });
});
