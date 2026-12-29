import { WAFV2Client, ListWebACLsCommand } from '@aws-sdk/client-wafv2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createWafService } from './waf-service.js';

const wafMock = mockClient(WAFV2Client);
const service = createWafService(() => new WAFV2Client({}));

beforeEach(() => {
  wafMock.reset();
});

describe('listWebAcls', () => {
  it('should list both scopes and stop although the last page has a marker', async () => {
    // Arrange
    wafMock
      .on(ListWebACLsCommand, { Scope: 'REGIONAL' })
      .resolves({ WebACLs: [{ Id: 'r', Name: 'shop', ARN: 'arn:r' }], NextMarker: 'shop' })
      .on(ListWebACLsCommand, { Scope: 'CLOUDFRONT' })
      .resolves({
        WebACLs: [{ Id: 'c', Name: 'site', ARN: 'arn:c', Description: 'The site' }],
        NextMarker: 'site',
      });

    // Act
    const webAcls = await service.listWebAcls();

    // Assert
    expect(webAcls).toEqual([
      { id: 'r', name: 'shop', arn: 'arn:r', scope: 'REGIONAL', description: null },
      { id: 'c', name: 'site', arn: 'arn:c', scope: 'CLOUDFRONT', description: 'The site' },
    ]);
    expect(wafMock.commandCalls(ListWebACLsCommand)).toHaveLength(2);
  });

  it('should read on with the marker after a full page', async () => {
    // Arrange
    const fullPage = Array.from({ length: 100 }, (_, index) => ({ Id: `${index}` }));
    wafMock
      .on(ListWebACLsCommand)
      .resolves({ WebACLs: [] })
      .on(ListWebACLsCommand, { Scope: 'REGIONAL', NextMarker: undefined })
      .resolves({ WebACLs: fullPage, NextMarker: 'last of page 1' })
      .on(ListWebACLsCommand, { Scope: 'REGIONAL', NextMarker: 'last of page 1' })
      .resolves({ WebACLs: [{ Id: '100' }], NextMarker: 'last of page 2' });

    // Act
    const webAcls = await service.listWebAcls();

    // Assert
    expect(webAcls.map((webAcl) => webAcl.id)).toEqual(
      Array.from({ length: 101 }, (_, index) => `${index}`),
    );
  });
});
