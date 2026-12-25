import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../test/changed-elsewhere';
import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  renderApp,
} from '../../test/test-utils';
import {
  analyzerUrl,
  createAnalyzer,
  createArchiveRule,
  EXTERNAL_ANALYZER,
} from './access-analyzer/access-analyzer-test-data';
import type { PasswordPolicy } from './account-settings/account-settings-api';
import {
  createCustomerPolicy,
  createPolicyDetail,
  createPolicyVersion,
  createRoleDetail,
  iamApiUrls,
  LAMBDA_TRUST_POLICY,
  LOGS_POLICY_DOCUMENT,
} from './iam-test-data';
import { openJsonPolicyEditor } from './policy-form/policy-editor-test-utils';

const ROLE_NAME = 'orders-role';
const ROLE_PATH = `/iam/roles/${ROLE_NAME}`;
const ROLE_URL = iamApiUrls.role(ROLE_NAME);
const ROLE_PAGE_ROUTES = {
  [ROLE_URL]: { body: { role: createRoleDetail(ROLE_NAME) } },
  [`${ROLE_URL}/policies`]: { body: { policies: [] } },
};

const trustPolicyOf = (service: string) =>
  LAMBDA_TRUST_POLICY.replace('lambda.amazonaws.com', service);

function editValue(label: string, value: string): void {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

describe('IAM saves', () => {
  describe('trust policy', () => {
    const trustUrl = `${ROLE_URL}/trust-policy`;
    const typed = trustPolicyOf('events.amazonaws.com');

    it('should keep the typed policy when it changed elsewhere, and save it again', async () => {
      // Arrange
      const user = userEvent.setup();
      const changed = trustPolicyOf('ecs.amazonaws.com');
      const fetchMock = mockApi({
        ...ROLE_PAGE_ROUTES,
        ...changedElsewhere({
          read: ROLE_URL,
          save: `PUT ${trustUrl}`,
          before: { role: createRoleDetail(ROLE_NAME) },
          after: { role: createRoleDetail(ROLE_NAME, { trustPolicy: changed }) },
        }),
      });
      renderApp(`${ROLE_PATH}/trust-policy`);
      await screen.findByLabelText('Trust policy');
      editValue('Trust policy', typed);

      // Act
      await user.click(screen.getByRole('button', { name: 'Update policy' }));

      // Assert
      expect(
        await screen.findByText('The trust policy changed since you opened this page'),
      ).toBeVisible();
      expect(screen.getByLabelText('Trust policy')).toHaveValue(typed);
      await user.click(screen.getByRole('button', { name: 'Update policy' }));
      expect(await screen.findByText(`Trust policy updated for ${ROLE_NAME}.`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PUT', trustUrl)).toEqual([
        { document: typed, loaded: LAMBDA_TRUST_POLICY },
        { document: typed, loaded: changed },
      ]);
    });

    it('should go back without a request when nothing changed', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(ROLE_PAGE_ROUTES);
      renderApp(`${ROLE_PATH}/trust-policy`);
      await screen.findByLabelText('Trust policy');

      // Act
      await user.click(screen.getByRole('button', { name: 'Update policy' }));

      // Assert
      expect(await screen.findByRole('tab', { name: 'Trust relationships' })).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PUT', trustUrl)).toEqual([]);
    });
  });

  describe('managed policy', () => {
    const policy = createCustomerPolicy('orders-policy');
    const policyUrl = iamApiUrls.policy(policy.arn);
    const versionsUrl = `${policyUrl}/versions`;
    const typed = LOGS_POLICY_DOCUMENT.replace('logs:*', 'sqs:*');

    async function openReview(user: ReturnType<typeof userEvent.setup>): Promise<void> {
      renderApp(`/iam/policies/${encodeURIComponent(policy.arn)}/edit`);
      fireEvent.change(await openJsonPolicyEditor(), { target: { value: typed } });
      await user.click(screen.getByRole('button', { name: 'Next' }));
    }

    it('should save a document made from an old default version only on purpose', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [versionsUrl]: { body: { versions: [] } },
        ...changedElsewhere({
          read: policyUrl,
          save: `POST ${versionsUrl}`,
          before: { policy: createPolicyDetail(policy) },
          after: {
            policy: createPolicyDetail(policy, {
              defaultVersionId: 'v2',
              document: LOGS_POLICY_DOCUMENT.replace('logs:*', 's3:*'),
            }),
          },
          saved: { status: 201, body: { version: createPolicyVersion('v3', true) } },
        }),
      });
      await openReview(user);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Save changes' }));

      // Assert
      expect(
        await screen.findByText('The policy changed since you opened this page'),
      ).toBeVisible();
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      expect(
        await screen.findByText('Policy orders-policy updated with version v3.'),
      ).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', versionsUrl)).toEqual([
        { document: typed, setAsDefault: true, loaded: { defaultVersionId: 'v1' } },
        { document: typed, setAsDefault: true, loaded: { defaultVersionId: 'v2' } },
      ]);
    });

    it('should not compare a version that does not become the default one', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [policyUrl]: { body: { policy: createPolicyDetail(policy) } },
        [versionsUrl]: { body: { versions: [] } },
        [`POST ${versionsUrl}`]: {
          status: 201,
          body: { version: createPolicyVersion('v2', false) },
        },
      });
      await openReview(user);

      // Act
      await user.click(await screen.findByRole('checkbox', { name: /as the default/ }));
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      await screen.findByText('Policy orders-policy updated with version v2.');
      expect(getRequestBodies(fetchMock, 'POST', versionsUrl)).toEqual([
        { document: typed, setAsDefault: false },
      ]);
    });
  });

  describe('password policy', () => {
    const policyUrl = '/api/iam/password-policy';
    const opened: PasswordPolicy = {
      minimumPasswordLength: 10,
      requireUppercaseCharacters: false,
      requireLowercaseCharacters: false,
      requireNumbers: false,
      requireSymbols: false,
      maxPasswordAge: 90,
      hardExpiry: false,
      allowUsersToChangePassword: false,
      passwordReusePrevention: null,
    };

    async function saveNumbersRequired(after: PasswordPolicy | null) {
      const user = userEvent.setup();
      const fetchMock = mockApi({
        '/api/iam/sts-settings': {
          body: { stsSettings: { globalEndpointTokenVersion: 'v1Token' } },
        },
        ...changedElsewhere({
          read: policyUrl,
          save: `PUT ${policyUrl}`,
          before: { passwordPolicy: opened },
          after: { passwordPolicy: after },
        }),
      });
      renderApp('/iam/account-settings/password-policy');
      await user.click(await screen.findByRole('checkbox', { name: /at least one number/ }));
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      await screen.findByText('The password policy changed since you opened this page');
      return { user, fetchMock };
    }

    it('should show the new values of the fields that the user left alone', async () => {
      // Arrange
      const changed = { ...opened, minimumPasswordLength: 16, requireSymbols: true };

      // Act
      const { user, fetchMock } = await saveNumbersRequired(changed);

      // Assert
      expect(screen.getByRole('spinbutton', { name: /minimum length/ })).toHaveValue(16);
      expect(screen.getByRole('checkbox', { name: /at least one number/ })).toBeChecked();
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      expect(await screen.findByText('Password policy updated.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PUT', policyUrl)).toEqual([
        { ...opened, requireNumbers: true, loaded: opened },
        { ...changed, requireNumbers: true, loaded: changed },
      ]);
    });

    it('should keep the days with the expiration that the user turned on', async () => {
      // Arrange: somebody else turns the expiration off
      const user = userEvent.setup();
      const changed = { ...opened, maxPasswordAge: null };
      const fetchMock = mockApi({
        '/api/iam/sts-settings': {
          body: { stsSettings: { globalEndpointTokenVersion: 'v1Token' } },
        },
        ...changedElsewhere({
          read: policyUrl,
          save: `PUT ${policyUrl}`,
          before: { passwordPolicy: opened },
          after: { passwordPolicy: changed },
        }),
      });
      renderApp('/iam/account-settings/password-policy');
      await user.click(
        await screen.findByRole('checkbox', { name: /requires administrator reset/ }),
      );
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Act
      expect(await screen.findByText('Expire passwords in day(s): none')).toBeVisible();
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByText('Password policy updated.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PUT', policyUrl)[1]).toEqual({
        ...opened,
        hardExpiry: true,
        loaded: changed,
      });
    });

    it('should store the whole policy again when it was deleted meanwhile', async () => {
      // Act
      const { user, fetchMock } = await saveNumbersRequired(null);
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByText('Password policy updated.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PUT', policyUrl)).toEqual([
        { ...opened, requireNumbers: true, loaded: opened },
        { ...opened, requireNumbers: true, loaded: null },
      ]);
    });
  });

  describe('archive rule', () => {
    const ruleUrl = `${analyzerUrl(EXTERNAL_ANALYZER)}/archive-rules/trusted-account`;
    const editPath = `/iam/access-analyzer/analyzers/${EXTERNAL_ANALYZER}/archive-rules/trusted-account/edit`;
    const analyzerRoutes = {
      [analyzerUrl(EXTERNAL_ANALYZER)]: { body: { analyzer: createAnalyzer() } },
      [`${analyzerUrl(EXTERNAL_ANALYZER)}/archive-rules`]: { body: { archiveRules: [] } },
    };
    const condition = {
      key: 'condition.aws:PrincipalOrgID',
      operator: 'exists' as const,
      values: ['true'],
    };
    const account = { key: 'principal.AWS', operator: 'eq' as const, values: ['111122223333'] };

    it('should keep the typed criteria and a property that the form does not list', async () => {
      // Arrange
      const user = userEvent.setup();
      const rule = createArchiveRule({ criteria: [condition, account] });
      const changed = createArchiveRule({ criteria: [condition] });
      const fetchMock = mockApi({
        ...analyzerRoutes,
        ...changedElsewhere({
          read: ruleUrl,
          save: `PUT ${ruleUrl}`,
          before: { archiveRule: rule },
          after: { archiveRule: changed },
        }),
      });
      renderApp(editPath);
      expect(
        await screen.findByRole('button', { name: /condition\.aws:PrincipalOrgID/ }),
      ).toBeVisible();
      fireEvent.change(screen.getByRole('textbox', { name: 'Value 2' }), {
        target: { value: '444455556666' },
      });

      // Act
      await user.click(screen.getByRole('button', { name: 'Save rule' }));

      // Assert
      expect(
        await screen.findByText('The archive rule changed since you opened this page'),
      ).toBeVisible();
      await user.click(screen.getByRole('button', { name: 'Save rule' }));
      expect(await screen.findByText('Archive rule trusted-account saved.')).toBeVisible();
      const criteria = [condition, { ...account, values: ['444455556666'] }];
      expect(getRequestBodies(fetchMock, 'PUT', ruleUrl)).toEqual([
        { criteria, archiveActiveFindings: false, loaded: { criteria: rule.criteria } },
        { criteria, archiveActiveFindings: false, loaded: { criteria: changed.criteria } },
      ]);
    });

    it('should save a property with two operators again after one was removed elsewhere', async () => {
      // Arrange: the form offers each property once, so only a stored rule has it twice
      const user = userEvent.setup();
      const contains = { ...account, operator: 'contains' as const, values: ['1111'] };
      const fetchMock = mockApi({
        ...analyzerRoutes,
        ...changedElsewhere({
          read: ruleUrl,
          save: `PUT ${ruleUrl}`,
          before: { archiveRule: createArchiveRule({ criteria: [account, contains] }) },
          after: { archiveRule: createArchiveRule({ criteria: [account] }) },
        }),
      });
      renderApp(editPath);
      fireEvent.change(await screen.findByRole('textbox', { name: 'Value 1' }), {
        target: { value: '444455556666' },
      });
      await user.click(screen.getByRole('button', { name: 'Save rule' }));
      await screen.findByText('The archive rule changed since you opened this page');

      // Act
      await user.click(screen.getByRole('button', { name: 'Save rule' }));

      // Assert
      expect(await screen.findByText('Archive rule trusted-account saved.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PUT', ruleUrl)[1]).toEqual({
        criteria: [{ ...account, values: ['444455556666'] }, contains],
        archiveActiveFindings: false,
        loaded: { criteria: [account] },
      });
    });

    it.each([
      ['go back without a request', 'Save rule', 0],
      ['still archive the findings', 'Save and archive active findings', 1],
    ])('should %s when the criteria are unchanged', async (_label, button, requestCount) => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...analyzerRoutes,
        [ruleUrl]: { body: { archiveRule: createArchiveRule() } },
        [`PUT ${ruleUrl}`]: { status: 204 },
      });
      renderApp(editPath);

      // Act
      await user.click(await screen.findByRole('button', { name: button }));

      // Assert
      expect(await screen.findByRole('tab', { name: 'Archive rules' })).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PUT', ruleUrl)).toHaveLength(requestCount);
    });
  });

  it('should keep the tags of AWS and send those that the dialog opened with', async () => {
    // Arrange
    const user = userEvent.setup();
    const tags = { 'aws:cloudformation:stack-name': 'shop', team: 'orders' };
    const fetchMock = mockApi({
      ...ROLE_PAGE_ROUTES,
      [ROLE_URL]: { body: { role: createRoleDetail(ROLE_NAME, { tags }) } },
      [`PUT ${ROLE_URL}/tags`]: { status: 204 },
    });
    renderApp(`${ROLE_PATH}?tab=tags`);
    await user.click(await screen.findByRole('button', { name: 'Manage tags' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Manage tags' }));
    expect(dialog.getAllByPlaceholderText('Enter key')).toHaveLength(1);

    // Act
    await user.click(dialog.getByRole('button', { name: /Remove/ }));
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Tags saved successfully.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', `${ROLE_URL}/tags`)).toEqual([
      { tags: {}, loaded: tags },
    ]);
  });

  describe('when a dialog is refused', () => {
    const refusal = { status: 400, body: errorBody('ValidationError', 'IAM said no.') };

    it('should show why the role summary was not saved, and close an unchanged one', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({ ...ROLE_PAGE_ROUTES, [`PATCH ${ROLE_URL}`]: refusal });
      renderApp(ROLE_PATH);
      const editButton = await screen.findByRole('button', {
        name: `Edit role summary for ${ROLE_NAME}`,
      });
      await user.click(editButton);
      const save = () => user.click(screen.getByRole('button', { name: 'Save changes' }));
      await user.type(await screen.findByRole('textbox', { name: 'Description' }), 'New');

      // Act
      await save();

      // Assert
      await expectErrorInDialog('Edit role summary', {
        header: 'Failed to update the role',
        message: 'IAM said no.',
      });
      await user.clear(screen.getByRole('textbox', { name: 'Description' }));
      await save();
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(getRequestBodies(fetchMock, 'PATCH', ROLE_URL)).toHaveLength(1);
    });

    it('should keep the Revoke active sessions dialog open, and open it anew', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ ...ROLE_PAGE_ROUTES, [`POST ${ROLE_URL}/revoke-sessions`]: refusal });
      renderApp(`${ROLE_PATH}?tab=revoke-sessions`);
      const openButton = await screen.findByRole('button', { name: 'Revoke active sessions' });
      await user.click(openButton);
      const dialog = within(await screen.findByRole('dialog'));

      // Act
      await user.click(dialog.getByRole('checkbox', { name: /I acknowledge/ }));
      await user.click(dialog.getByRole('button', { name: 'Revoke active sessions' }));

      // Assert
      await expectErrorInDialog('Revoke active sessions?', {
        header: 'Failed to revoke active sessions',
        message: 'IAM said no.',
      });
      await user.click(dialog.getByRole('button', { name: 'Cancel' }));
      await user.click(openButton);
      expect(await screen.findByRole('checkbox', { name: /I acknowledge/ })).not.toBeChecked();
      expect(screen.queryByText('IAM said no.')).not.toBeInTheDocument();
    });
  });
});
