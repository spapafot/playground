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

  it('should pair builds whose descriptions name the architecture in other words', () => {
    // Arrange
    const suse = (architecture: string, word: string) =>
      image({
        imageId: `ami-${architecture}`,
        name: `suse-sles-16-0-v20251104-hvm-ssd-${architecture}`,
        description: `SUSE Linux Enterprise Server 16.0 (HVM, 64-bit (${word}), SSD-Backed AMI)`,
        architecture,
      });

    // Act
    const products = groupAmiProducts([suse('x86_64', 'x86'), suse('arm64', 'Arm')]);

    // Assert
    expect(products).toHaveLength(1);
    expect(products[0]).toMatchObject({ osLabel: 'SUSE Linux', platform: 'suse' });
    expect(products[0]?.variants).toHaveLength(2);
  });

  it('should tell AMIs apart by name when they share one description', () => {
    // Arrange
    const redHat = (version: string, architecture: string) =>
      image({
        imageId: `ami-${version}-${architecture}`,
        name: `RHEL-${version}_HVM-20250513-${architecture}-0-Hourly2-GP3`,
        description: 'Provided by Red Hat, Inc.',
        architecture,
      });

    // Act
    const products = groupAmiProducts([
      redHat('10.0.0', 'x86_64'),
      redHat('10.0.0', 'arm64'),
      redHat('9.6.0', 'x86_64'),
      redHat('9.6.0', 'arm64'),
    ]);

    // Assert
    expect(products.map((product) => [product.title, product.variants.length])).toEqual([
      ['RHEL-10.0.0_HVM-20250513-0-Hourly2-GP3', 2],
      ['RHEL-9.6.0_HVM-20250513-0-Hourly2-GP3', 2],
    ]);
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
