import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { cognitoApiUrls, createUserPoolDetail, TEST_POOL_ID } from '../../cognito-test-data';
import { securityApiUrls } from '../security-test-data';

const PAGE_PATH = `/cognito/user-pools/${TEST_POOL_ID}/security/aws-waf`;
const WEB_ACL = {
  name: 'lc-cog-acl',
  arn: 'arn:aws:wafv2:us-east-1:000000000000:regional/webacl/lc-cog-acl/1',
  description: null,
};

function mocks(webAcl: typeof WEB_ACL | null, webAcls = [WEB_ACL]) {
  return {
    [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } },
    [securityApiUrls.webAcl]: { body: { webAcl } },
    [securityApiUrls.webAcls]: { body: { webAcls } },
    [`PUT ${securityApiUrls.webAcl}`]: { status: 204 },
  };
}

describe('AWS WAF pages', () => {
  it('should put a web ACL in front of the user pool', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(mocks(null));
    renderApp(PAGE_PATH);
    expect(await screen.findByText('Inactive')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Edit AWS WAF' }));

    // Act
    await user.click(
      await screen.findByRole('checkbox', { name: 'Use AWS WAF with your user pool' }),
    );
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Choose a web ACL.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: /AWS WAF web ACL/ }));
    await user.click(await screen.findByRole('option', { name: 'lc-cog-acl' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText(/AWS WAF settings for user pool .* updated/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', securityApiUrls.webAcl)).toEqual([
      { webAclArn: WEB_ACL.arn },
    ]);
  });

  it('should take the web ACL off, and show a refusal on the form', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...mocks(WEB_ACL),
      [`PUT ${securityApiUrls.webAcl}`]: {
        status: 400,
        body: errorBody('WAFUnavailableEntityException', 'Try your request again.'),
      },
    });
    renderApp(PAGE_PATH);
    expect(await screen.findByRole('link', { name: 'lc-cog-acl' })).toHaveAttribute(
      'href',
      '/waf/web-acls?webAcl=regional%2Flc-cog-acl%2F1',
    );
    await user.click(screen.getByRole('button', { name: 'Edit AWS WAF' }));

    // Act
    await user.click(
      await screen.findByRole('checkbox', { name: 'Use AWS WAF with your user pool' }),
    );
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Try your request again.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', securityApiUrls.webAcl)).toEqual([
      { webAclArn: null },
    ]);
  });

  it('should show a web ACL that the list does not hold, and send nothing for it', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi(mocks(WEB_ACL, []));
    renderApp(`${PAGE_PATH}/edit/acl`);

    expect(await screen.findByText('lc-cog-acl')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('heading', { level: 1, name: /AWS WAF/ })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', securityApiUrls.webAcl)).toEqual([]);
  });

  it('should lead to a new web ACL when there is none', async () => {
    const user = userEvent.setup();
    mockApi(mocks(null, []));
    renderApp(`${PAGE_PATH}/edit/acl`);

    await user.click(
      await screen.findByRole('checkbox', { name: 'Use AWS WAF with your user pool' }),
    );

    expect(await screen.findByText(/There are no regional web ACLs/)).toBeVisible();
    expect(screen.getByRole('link', { name: /^Create web ACL/ })).toHaveAttribute(
      'href',
      '/waf/web-acls/create',
    );
  });
});
