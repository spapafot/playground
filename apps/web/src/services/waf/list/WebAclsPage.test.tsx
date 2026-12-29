import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import type { WebAcl } from '../waf-types';

const SAMPLE: WebAcl = {
  id: 'acl-1',
  name: 'shop-acl',
  arn: 'arn:aws:wafv2:us-east-1:000000000000:regional/webacl/shop-acl/acl-1',
  scope: 'REGIONAL',
  description: null,
};

describe('WebAclsPage', () => {
  it('should list what the API answers', async () => {
    // Arrange
    mockApi({ '/api/waf/web-acls': { body: { webAcls: [SAMPLE] } } });

    // Act
    renderApp('/waf');

    // Assert
    expect(await screen.findByRole('rowheader', { name: 'shop-acl' })).toBeInTheDocument();
  });

  it('should say so when there is nothing', async () => {
    // Arrange
    mockApi({ '/api/waf/web-acls': { body: { webAcls: [] } } });

    // Act
    renderApp('/waf/web-acls');

    // Assert
    expect(await screen.findByText('No protection packs (web ACLs)')).toBeInTheDocument();
  });
});
