import { describe, expect, it } from 'vitest';

import { armImage, image, windowsImage } from '../volumes/ebs-test-data';
import { EMPTY_AMI_FILTERS, filterAmiProducts, groupAmiProducts } from './ami-catalog';

describe('AMI Catalog products', () => {
  it('should pair the x86 and Arm builds of one AMI in one product, x86 first', () => {
    // Act
    const products = groupAmiProducts([armImage(), windowsImage(), image()]);

    // Assert
    expect(products).toHaveLength(2);
    const [amazonLinux, windows] = products;
    expect(amazonLinux).toMatchObject({
      title: 'al2023-ami-2023.8.20251104.0-kernel-6.18',
      osLabel: 'Amazon Linux',
      platform: 'amazon',
      freeTierEligible: true,
      verifiedProvider: true,
    });
    expect(amazonLinux?.variants.map((variant) => variant.label)).toEqual([
      '64-bit (x86), uefi-preferred',
      '64-bit (Arm), uefi',
    ]);
    expect(windows).toMatchObject({
      osLabel: 'Windows',
      platform: 'windows',
      osCategory: 'windows',
    });
  });

  it('should filter by free tier, OS category and search text', () => {
    // Arrange
    const products = groupAmiProducts([image(), armImage(), windowsImage()]);

    // Act
    const freeTier = filterAmiProducts(products, { ...EMPTY_AMI_FILTERS, freeTierOnly: true });
    const windows = filterAmiProducts(products, {
      ...EMPTY_AMI_FILTERS,
      osCategories: ['windows'],
    });
    const search = filterAmiProducts(products, { ...EMPTY_AMI_FILTERS, search: 'WINDOWS' });

    // Assert
    expect(freeTier.map((product) => product.osLabel)).toEqual(['Amazon Linux']);
    expect(windows.map((product) => product.osLabel)).toEqual(['Windows']);
    expect(search.map((product) => product.osLabel)).toEqual(['Windows']);
  });

  it('should narrow a product to the variants of the chosen architectures', () => {
    // Arrange
    const products = groupAmiProducts([image(), armImage(), windowsImage()]);

    // Act
    const arm = filterAmiProducts(products, { ...EMPTY_AMI_FILTERS, architectures: ['arm64'] });

    // Assert
    expect(arm).toHaveLength(1);
    expect(arm[0]?.variants.map((variant) => variant.image.architecture)).toEqual(['arm64']);
  });
});
