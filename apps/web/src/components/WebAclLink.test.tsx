import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { wafPaths } from '../services/waf/waf-paths';
import { WebAclLink } from './WebAclLink';

function renderLink(arn: string): void {
  render(
    <MemoryRouter>
      <WebAclLink arn={arn} />
    </MemoryRouter>,
  );
}

describe('WebAclLink', () => {
  it('should lead to the page of the web ACL by its name', () => {
    // Act
    renderLink('arn:aws:wafv2:us-east-1:000000000000:regional/webacl/shop-acl/1a');

    // Assert
    expect(screen.getByRole('link', { name: 'shop-acl' })).toHaveAttribute(
      'href',
      wafPaths.webAcl({ scope: 'REGIONAL', name: 'shop-acl', id: '1a' }),
    );
  });

  it('should show the ARN of a web ACL without a page as text', () => {
    // Arrange: AWS WAF Classic
    const arn = 'arn:aws:waf-regional:us-east-1:000000000000:webacl/1a';

    // Act
    renderLink(arn);

    // Assert
    expect(screen.getByText(arn)).toBeVisible();
    expect(screen.queryByRole('link')).toBeNull();
  });
});
