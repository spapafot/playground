import { describe, expect, it } from 'vitest';

import { toGroupsCsv, toRulesCsv } from './security-group-csv';
import { createGroup, createRule, GROUP_ID } from './security-group-test-data';

const FORMULA = '=1+1';

describe('security group CSV files', () => {
  it('should make the names and the description of a group harmless', () => {
    // Arrange
    const group = createGroup({ name: FORMULA, groupName: FORMULA, description: FORMULA });

    // Act
    const line = toGroupsCsv([group]).split('\r\n')[1]?.split(',');

    // Assert
    expect([line?.[0], line?.[2], line?.[4]]).toEqual(["'=1+1", "'=1+1", "'=1+1"]);
  });

  it('should make the text of a rule harmless and leave its ports, source and gaps alone', () => {
    // Arrange
    const rule = createRule({ name: '@web', description: null, cidrIpv4: '10.0.0.0/8' });

    // Act
    const file = toRulesCsv(
      [createGroup({ groupName: '-web' })],
      [{ ...rule, groupId: GROUP_ID, direction: 'inbound' }],
    );

    // Assert
    expect(file.split('\r\n')[1]).toBe(
      `${GROUP_ID},'-web,Inbound,'@web,${rule.ruleId},IPv4,SSH,TCP,22,10.0.0.0/8,-`,
    );
  });
});
