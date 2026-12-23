import { describe, expect, it } from 'vitest';

import {
  chooseRegistry,
  createCacheRuleValues,
  secretNameOf,
  toCacheRuleInput,
  upstreamRegistryName,
  validateCacheRuleForm,
} from './cache-rule-model';

const SECRET_ARN =
  'arn:aws:secretsmanager:us-east-1:000000000000:secret:ecr-pullthroughcache/hub-AbCdEf';

describe('cache rule model', () => {
  it('should suggest the prefix of the chosen registry until the user writes one', () => {
    // Arrange
    const suggested = chooseRegistry(createCacheRuleValues(), 'quay');
    const written = { ...suggested, cachePrefix: { isRoot: false, prefix: 'team' } };

    // Act and assert
    expect(suggested.cachePrefix.prefix).toBe('quay');
    expect(chooseRegistry(written, 'kubernetes').cachePrefix.prefix).toBe('team');
  });

  it('should ask for a secret only where the registry needs one', () => {
    const values = createCacheRuleValues();
    expect(validateCacheRuleForm(values).credentialArn).toBeNull();
    expect(validateCacheRuleForm(chooseRegistry(values, 'docker-hub')).credentialArn).toBe(
      'Choose a secret.',
    );
  });

  it('should not send a secret that was chosen for another registry', () => {
    const values = { ...createCacheRuleValues(), credentialArn: SECRET_ARN };
    expect(toCacheRuleInput(values)).toEqual({
      cachePrefix: 'ecr-public',
      upstreamUrl: 'public.ecr.aws',
      upstreamPrefix: 'ROOT',
      credentialArn: undefined,
    });
  });

  it.each([
    ['', 'Enter a prefix.'],
    ['a', 'The prefix must be at least 2 characters.'],
    ['a'.repeat(31), 'The prefix can be at most 30 characters.'],
    ['Team', expect.stringMatching(/^Use lowercase letters/)],
    ['team/hub', null],
  ])('should check the cache prefix "%s"', (prefix, expected) => {
    const values = { ...createCacheRuleValues(), cachePrefix: { isRoot: false, prefix } };
    expect(validateCacheRuleForm(values).cachePrefix).toEqual(expected);
  });

  it('should ask for the host of an Azure registry', () => {
    const values = chooseRegistry(createCacheRuleValues(), 'azure');
    expect(validateCacheRuleForm({ ...values, customUrl: 'https://a.azurecr.io' }).customUrl).toBe(
      'Enter the host of the registry, such as myregistry.azurecr.io.',
    );
    expect(validateCacheRuleForm({ ...values, customUrl: 'a.azurecr.io' }).customUrl).toBeNull();
  });

  it('should name registries and secrets', () => {
    expect(upstreamRegistryName('registry-1.docker.io')).toBe('Docker Hub');
    expect(upstreamRegistryName('a.azurecr.io')).toBe('Microsoft Azure Container Registry');
    expect(upstreamRegistryName('example.com')).toBe('example.com');
    expect(secretNameOf(SECRET_ARN)).toBe('ecr-pullthroughcache/hub');
  });
});
