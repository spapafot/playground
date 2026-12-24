import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, expectErrorInDialog, mockApi, renderApp } from '../../test/test-utils';
import { ecrPaths } from './ecr-paths';
import { createRepository, registryInfo, repositoryApiUrl } from './ecr-test-data';

type Dialog = ReturnType<typeof within>;

const NAME = 'team/app';
const MESSAGE = 'ECR does not accept this value.';
const REFUSED = { status: 400, body: errorBody('InvalidParameterException', MESSAGE) };
const REGISTRY_ID = '000000000000';
const POLICY_URL = repositoryApiUrl(NAME, '/policy');
const LIFECYCLE_URL = repositoryApiUrl(NAME, '/lifecycle-policy');
const TAGS_URL = repositoryApiUrl(NAME, '/tags');
const REGISTRY_POLICY_URL = '/api/ecr/registry/policy';
const REPLICATION_URL = '/api/ecr/registry/replication';
const CACHE_RULES_URL = '/api/ecr/registry/cache-rules';
const TYPED_POLICY = '{"Statement":[]}';
const LIFECYCLE_POLICY = JSON.stringify({
  rules: [
    {
      rulePriority: 1,
      selection: { tagStatus: 'any', countType: 'imageCountMoreThan', countNumber: 5 },
      action: { type: 'expire' },
    },
  ],
});

function mockEcr(extraRoutes: Parameters<typeof mockApi>[0]) {
  mockApi({
    '/api/ecr/registry': { body: { registry: registryInfo } },
    [repositoryApiUrl(NAME)]: { body: { repository: createRepository(NAME) } },
    [POLICY_URL]: { body: { policy: TYPED_POLICY } },
    [LIFECYCLE_URL]: { body: { policy: LIFECYCLE_POLICY } },
    [TAGS_URL]: { body: { tags: { env: 'dev' } } },
    [REGISTRY_POLICY_URL]: { body: { policy: TYPED_POLICY } },
    [REPLICATION_URL]: {
      body: {
        replication: {
          registryId: REGISTRY_ID,
          rules: [
            {
              destinations: [{ region: 'eu-west-1', registryId: REGISTRY_ID }],
              prefixFilters: [],
            },
          ],
        },
      },
    },
    [CACHE_RULES_URL]: {
      body: {
        cacheRules: [
          {
            cachePrefix: 'hub',
            upstreamUrl: 'registry-1.docker.io',
            upstreamPrefix: 'library',
            credentialArn: `arn:aws:secretsmanager:us-east-1:${REGISTRY_ID}:secret:ecr-pullthroughcache/hub-AbCdEf`,
            createdAt: '2026-12-23T10:00:00.000Z',
          },
        ],
      },
    },
    '/api/secretsmanager/secrets': { body: { secrets: [] } },
    ...extraRoutes,
  });
}

function typeInto(role: string, name: string, value: string) {
  return (dialog: Dialog) => {
    fireEvent.change(dialog.getByRole(role, { name }), { target: { value } });
    return () => expect(dialog.getByRole(role, { name })).toHaveDisplayValue(value);
  };
}

function typeJson(label: string, value: string) {
  return (dialog: Dialog) => {
    fireEvent.change(dialog.getByLabelText(label), { target: { value } });
    return () => expect(dialog.getByLabelText(label)).toHaveValue(value);
  };
}

function press(user: UserEvent, role: string, name: string | RegExp) {
  return async () => user.click(await screen.findByRole(role, { name }));
}

interface RefusedSave {
  dialogName: string;
  page: string;
  route: string;
  /** Of the button that saves; "Save" when left out. */
  button?: string;
  header: string;
  /** Opens the dialog. */
  open: (user: UserEvent) => Array<() => Promise<void>>;
  /** Types something and returns the check that it is still there. */
  fill?: (dialog: Dialog) => () => void;
}

const REFUSED_SAVES: RefusedSave[] = [
  {
    dialogName: 'Edit lifecycle rule',
    page: ecrPaths.repository(NAME, 'lifecycle'),
    route: `PUT ${LIFECYCLE_URL}`,
    button: 'Save changes',
    header: 'Failed to save lifecycle rule',
    open: (user) => [press(user, 'radio', /rule 1/), press(user, 'button', 'Edit')],
    fill: typeInto('textbox', 'Rule description - optional', 'Keep five'),
  },
  {
    dialogName: 'Edit lifecycle policy JSON',
    page: ecrPaths.repository(NAME, 'lifecycle'),
    route: `PUT ${LIFECYCLE_URL}`,
    header: 'Failed to save lifecycle policy',
    open: (user) => [press(user, 'button', 'Edit JSON')],
    fill: typeJson('Lifecycle policy', LIFECYCLE_POLICY.replace('5', '6')),
  },
  {
    dialogName: 'Edit policy JSON',
    page: ecrPaths.repository(NAME, 'permissions'),
    route: `PUT ${POLICY_URL}`,
    header: 'Failed to save policy',
    open: (user) => [press(user, 'button', 'Edit policy JSON')],
    fill: typeJson('Repository policy', '{"Statement":[{}]}'),
  },
  {
    dialogName: 'Manage tags',
    page: ecrPaths.repository(NAME, 'tags'),
    route: `PUT ${TAGS_URL}`,
    header: 'Failed to update tags',
    open: (user) => [press(user, 'button', 'Manage tags')],
  },
  {
    dialogName: 'Edit policy JSON',
    page: ecrPaths.registryPermissions,
    route: `PUT ${REGISTRY_POLICY_URL}`,
    header: 'Failed to save registry policy',
    open: (user) => [press(user, 'button', 'Edit policy JSON')],
    fill: typeJson('Registry policy', '{"Statement":[{}]}'),
  },
  {
    dialogName: 'Edit replication rule 1',
    page: ecrPaths.replication,
    route: `PUT ${REPLICATION_URL}`,
    header: 'Failed to save replication rule',
    open: (user) => [press(user, 'radio', /rule 1/), press(user, 'button', 'Edit')],
    fill: typeInto('textbox', 'Repository filters - optional', 'prod'),
  },
  {
    dialogName: 'Edit credentials of hub',
    page: ecrPaths.cacheRules,
    route: `PATCH ${CACHE_RULES_URL}/hub`,
    header: 'Failed to update cache rule',
    open: (user) => [press(user, 'radio', 'Select hub'), press(user, 'button', 'Edit credentials')],
  },
];

describe('A save that ECR refuses', () => {
  it.each(REFUSED_SAVES)(
    'should show "$header" in the dialog and keep the input',
    async ({ dialogName, page, route, button = 'Save', header, open, fill }) => {
      // Arrange
      const user = userEvent.setup();
      mockEcr({ [route]: REFUSED });
      renderApp(page);
      for (const step of open(user)) await step();
      const dialog = within(await screen.findByRole('dialog', { name: dialogName }));
      const expectInput = fill?.(dialog);

      // Act
      await user.click(dialog.getByRole('button', { name: button }));

      // Assert
      await expectErrorInDialog(dialogName, { header, message: MESSAGE });
      expectInput?.();
    },
  );

  it('should show only the warning when the setting changed elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    mockEcr({
      [`PUT ${LIFECYCLE_URL}`]: {
        status: 409,
        body: errorBody('ChangedSinceLoadedException', MESSAGE),
      },
    });
    renderApp(ecrPaths.repository(NAME, 'lifecycle'));
    await user.click(await screen.findByRole('button', { name: 'Edit JSON' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Edit lifecycle policy JSON' }));

    // Act
    await user.click(dialog.getByRole('button', { name: 'Save' }));

    // Assert
    await waitFor(() =>
      expect(
        dialog.getByText('The lifecycle policy changed since you opened this page'),
      ).toBeInTheDocument(),
    );
    expect(dialog.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByText(MESSAGE)).not.toBeInTheDocument();
  });
});
