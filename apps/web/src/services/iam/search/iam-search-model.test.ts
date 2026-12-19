import { describe, expect, it } from 'vitest';

import {
  createAwsPolicy,
  createCustomerPolicy,
  createGroupSummary,
  createRoleSummary,
  createUserSummary,
} from '../iam-test-data';
import { MAX_RESULTS_PER_GROUP, searchIamResources, type IamSearchLists } from './iam-search-model';

const EMPTY_LISTS: IamSearchLists = {
  roles: [],
  policies: [],
  users: [],
  groups: [],
  identityProviders: [],
};

describe('searchIamResources', () => {
  it('should return no groups when the text is blank', () => {
    // Arrange
    const lists = { ...EMPTY_LISTS, roles: [createRoleSummary('deploy-role')] };

    // Act
    const groups = searchIamResources('   ', lists);

    // Assert
    expect(groups).toEqual([]);
  });

  it('should match names in every resource type with the case ignored', () => {
    // Arrange
    const lists: IamSearchLists = {
      roles: [createRoleSummary('DeployRole'), createRoleSummary('reader')],
      policies: [createCustomerPolicy('deploy-policy')],
      users: [createUserSummary('deployer')],
      groups: [createGroupSummary('Deployers')],
      identityProviders: [
        {
          arn: 'arn:aws:iam::000000000000:saml-provider/deploy-idp',
          name: 'deploy-idp',
          type: 'SAML',
          createDate: null,
        },
      ],
    };

    // Act
    const groups = searchIamResources('DEPLOY', lists);

    // Assert
    expect(
      groups.map((group) => [group.label, group.results.map((result) => result.name)]),
    ).toEqual([
      ['Roles', ['DeployRole']],
      ['Policies', ['deploy-policy']],
      ['Users', ['deployer']],
      ['User groups', ['Deployers']],
      ['Identity providers', ['deploy-idp']],
    ]);
    expect(groups[0]?.results[0]?.href).toBe('/iam/roles/DeployRole');
  });

  it('should put names that start with the text before names that only contain it', () => {
    // Arrange
    const lists = {
      ...EMPTY_LISTS,
      policies: [createAwsPolicy('AmazonS3ReadOnlyAccess'), createCustomerPolicy('s3-writer')],
    };

    // Act
    const [policies] = searchIamResources('s3', lists);

    // Assert
    expect(policies?.results.map((result) => result.name)).toEqual([
      's3-writer',
      'AmazonS3ReadOnlyAccess',
    ]);
  });

  it('should keep the first matches of a long group and count them all', () => {
    // Arrange
    const matchCount = MAX_RESULTS_PER_GROUP + 2;
    const roles = Array.from({ length: matchCount }, (_, index) =>
      createRoleSummary(`app-role-${index}`),
    );

    // Act
    const [group] = searchIamResources('app', { ...EMPTY_LISTS, roles });

    // Assert
    expect(group?.total).toBe(matchCount);
    expect(group?.results).toHaveLength(MAX_RESULTS_PER_GROUP);
  });
});
