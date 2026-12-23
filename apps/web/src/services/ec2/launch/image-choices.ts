import type { SelectProps } from '@cloudscape-design/components/select';

import type { AmiProduct, AmiVariant } from '../images/ami-catalog';
import type { ImageSummary } from '../images/images-types';
import type { InstanceTypeSummary } from '../shared/ec2-shared-types';
import { supportsArchitecture } from './instance-type-options';

/** The Quick Start tiles: only the OS families the emulator has AMIs for. */
export type QuickStartFamily = 'amazon-linux' | 'ubuntu' | 'windows' | 'red-hat' | 'suse';

export const QUICK_START_FAMILIES: ReadonlyArray<{
  family: QuickStartFamily;
  label: string;
  osLabel: string;
}> = [
  { family: 'amazon-linux', label: 'Amazon Linux', osLabel: 'Amazon Linux' },
  { family: 'ubuntu', label: 'Ubuntu', osLabel: 'Ubuntu' },
  { family: 'windows', label: 'Windows', osLabel: 'Windows' },
  { family: 'red-hat', label: 'Red Hat', osLabel: 'Red Hat' },
  { family: 'suse', label: 'SUSE Linux', osLabel: 'SUSE Linux' },
];

/**
 * The AMI each tile starts on, where it is not the newest build: Amazon Linux 2023 (without the
 * minimal and ECS builds), the latest RHEL and the SUSE server without SAP.
 */
const DEFAULT_IMAGE_NAMES: Partial<Record<QuickStartFamily, RegExp>> = {
  'amazon-linux': /^al2023-ami-2023\./,
  'red-hat': /^RHEL-10\./,
  suse: /^suse-sles-\d/,
};
const DEFAULT_ARCHITECTURE = 'x86_64';
const DEFAULT_LINUX_USERNAME = 'ec2-user';
/** The first user of an AMI, for the operating systems that do not use ec2-user. */
const USERNAMES: Readonly<Record<string, string>> = {
  Ubuntu: 'ubuntu',
  Windows: 'Administrator',
};

export interface ImageChoice {
  product: AmiProduct;
  variant: AmiVariant;
}

export function findImageChoice(
  products: readonly AmiProduct[],
  imageId: string | null,
): ImageChoice | undefined {
  if (!imageId) return undefined;
  for (const product of products) {
    const variant = product.variants.find(({ image }) => image.imageId === imageId);
    if (variant) return { product, variant };
  }
  return undefined;
}

export function familyOf(product: AmiProduct | undefined): QuickStartFamily | null {
  return QUICK_START_FAMILIES.find((item) => item.osLabel === product?.osLabel)?.family ?? null;
}

function familyProducts(products: readonly AmiProduct[], family: QuickStartFamily): AmiProduct[] {
  const osLabel = QUICK_START_FAMILIES.find((item) => item.family === family)?.osLabel;
  return products.filter((product) => product.osLabel === osLabel);
}

function isDefaultImage(image: ImageSummary, family: QuickStartFamily): boolean {
  return (
    image.architecture === DEFAULT_ARCHITECTURE &&
    Boolean(DEFAULT_IMAGE_NAMES[family]?.test(image.name ?? ''))
  );
}

/** The Quick Start list of a family, with the console's default AMI first. */
export function quickStartProducts(
  products: readonly AmiProduct[],
  family: QuickStartFamily,
): AmiProduct[] {
  const listed = familyProducts(products, family);
  const preferred = listed.find((product) =>
    product.variants.some(({ image }) => isDefaultImage(image, family)),
  );
  return preferred ? [preferred, ...listed.filter((product) => product !== preferred)] : listed;
}

/** The AMI a tile selects: the first product of the family, x86 first. */
export function defaultImageOf(
  products: readonly AmiProduct[],
  family: QuickStartFamily = 'amazon-linux',
): ImageSummary | undefined {
  const product = quickStartProducts(products, family)[0];
  return (
    product?.variants.find(({ image }) => image.architecture === DEFAULT_ARCHITECTURE)?.image ??
    product?.variants[0]?.image
  );
}

/** The same product's build for an architecture, else its first build. */
export function variantFor(product: AmiProduct, architecture: string | null): AmiVariant {
  return (
    product.variants.find(({ image }) => image.architecture === architecture) ??
    (product.variants[0] as AmiVariant)
  );
}

/** The AMI, or the build of its product that runs on the instance type. */
export function imageForType(
  products: readonly AmiProduct[],
  image: ImageSummary,
  type: InstanceTypeSummary | undefined,
): ImageSummary {
  if (!type || supportsArchitecture(type, image.architecture)) return image;
  const product = products.find(({ variants }) =>
    variants.some((variant) => variant.image.imageId === image.imageId),
  );
  return (
    product?.variants.find((variant) => supportsArchitecture(type, variant.image.architecture))
      ?.image ?? image
  );
}

export function usernameOf(product: AmiProduct): string {
  return USERNAMES[product.osLabel] ?? DEFAULT_LINUX_USERNAME;
}

/** The AMI select's option, in the captured layout. */
export function toProductOption(product: AmiProduct, variant: AmiVariant): SelectProps.Option {
  const { image } = variant;
  return {
    value: product.key,
    label: product.title,
    labelTag: product.freeTierEligible ? 'Free tier eligible' : undefined,
    description: product.variants
      .map((item) => `${item.image.imageId} (${item.label})`)
      .join(' / '),
    tags: [
      `Virtualization: ${image.virtualizationType ?? '-'}`,
      `ENA enabled: ${image.enaSupport}`,
      `Root device type: ${image.rootDeviceType ?? '-'}`,
    ],
  };
}

/** "2026-11-12", as the AMI details show the creation date. */
export function creationDateOf(image: ImageSummary): string {
  return image.creationDate ? image.creationDate.slice(0, 'YYYY-MM-DD'.length) : '-';
}
