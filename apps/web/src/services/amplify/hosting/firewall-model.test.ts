import { describe, expect, it } from 'vitest';

import { allCountries, countryName } from './firewall-model';

describe('allCountries', () => {
  it('should offer each country once, with the code that WAF takes', () => {
    // Act
    const countries = allCountries();

    // Assert
    const names = countries.map(({ name }) => name);
    expect(new Set(names).size).toBe(names.length);
    expect(countries).toContainEqual({ code: 'DE', name: 'Germany' });
    expect(countries).toContainEqual({ code: 'GB', name: 'United Kingdom' });
    const notInWaf = ['DD', 'UK', 'SU', 'IC', 'EU'];
    expect(countries.filter(({ code }) => notInWaf.includes(code))).toEqual([]);
  });

  it('should name a stored code, and show one that has no name as it is', () => {
    expect(countryName('FR')).toBe('France');
    expect(countryName('DD')).toBe('DD');
  });
});
