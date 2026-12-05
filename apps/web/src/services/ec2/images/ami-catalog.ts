import type { ImageSummary } from './images-types';

export type OsCategory = 'linux' | 'windows';

/** The console's architecture names, in the order of its Architecture filter. */
export const ARCHITECTURE_LABELS: ReadonlyArray<readonly [architecture: string, label: string]> = [
  ['arm64', '64-bit (Arm)'],
  ['i386', '32-bit (x86)'],
  ['x86_64', '64-bit (x86)'],
  ['x86_64_mac', '64-bit (Mac)'],
  ['arm64_mac', '64-bit (Mac-Arm)'],
];

export const OS_CATEGORY_LABELS: ReadonlyArray<readonly [category: OsCategory, label: string]> = [
  ['linux', 'All Linux/Unix'],
  ['windows', 'All Windows'],
];

// The architecture word in AMI names and descriptions; variants differ only by it
const ARCHITECTURE_WORD = /\b(?:x86_64|arm64|aarch64)\b/g;
const ARCHITECTURE_NAME_PART = /[-_](?:x86_64|arm64|aarch64)(?=[-_.]|$)/g;
const AMAZON_LINUX_NAME = /^(?:amzn|al20|aws-pcs)/;
const BOTTLEROCKET_NAME = /^bottlerocket/;
// The console lists Amazon Linux first; x86 comes before Arm in the radios
const OS_ORDER = ['Amazon Linux', 'Bottlerocket', 'Other Linux', 'Windows'];
const ARCHITECTURE_ORDER = ['x86_64', 'arm64'];

export interface AmiVariant {
  image: ImageSummary;
  /** "64-bit (x86), uefi-preferred", as in the card's radios and ID line. */
  label: string;
}

/** One catalog card: an AMI and its other-architecture twins. */
export interface AmiProduct {
  key: string;
  /** The AMI name without the architecture. */
  title: string;
  /** "Amazon Linux", "Bottlerocket", "Windows" or "Other Linux". */
  osLabel: string;
  /** The card's "Platform:" value: amazon, bottlerocket, windows or linux. */
  platform: string;
  osCategory: OsCategory;
  freeTierEligible: boolean;
  /** Published by Amazon. */
  verifiedProvider: boolean;
  /** x86 first. */
  variants: AmiVariant[];
}

export interface AmiCatalogFilters {
  search: string;
  freeTierOnly: boolean;
  osCategories: readonly OsCategory[];
  architectures: readonly string[];
}

export const EMPTY_AMI_FILTERS: AmiCatalogFilters = {
  search: '',
  freeTierOnly: false,
  osCategories: [],
  architectures: [],
};

export function architectureLabel(architecture: string | null): string {
  return ARCHITECTURE_LABELS.find(([value]) => value === architecture)?.[1] ?? architecture ?? '-';
}

export function variantLabel(image: ImageSummary): string {
  const label = architectureLabel(image.architecture);
  return image.bootMode ? `${label}, ${image.bootMode}` : label;
}

function productKey(image: ImageSummary): string {
  const text = image.description ?? image.name ?? image.imageId;
  return text.replace(ARCHITECTURE_WORD, '').replace(/\s+/g, ' ').trim();
}

/** The emulator answers Platform "Windows" where EC2 answers "windows". */
function isWindows(image: ImageSummary): boolean {
  return image.platform?.toLowerCase() === 'windows';
}

function osLabelOf(image: ImageSummary): string {
  if (isWindows(image)) return 'Windows';
  const name = image.name ?? '';
  if (BOTTLEROCKET_NAME.test(name)) return 'Bottlerocket';
  if (AMAZON_LINUX_NAME.test(name)) return 'Amazon Linux';
  return 'Other Linux';
}

const PLATFORM_BY_OS: Readonly<Record<string, string>> = {
  'Amazon Linux': 'amazon',
  Bottlerocket: 'bottlerocket',
  Windows: 'windows',
  'Other Linux': 'linux',
};

function architectureRank(image: ImageSummary): number {
  const rank = ARCHITECTURE_ORDER.indexOf(image.architecture ?? '');
  return rank === -1 ? ARCHITECTURE_ORDER.length : rank;
}

/**
 * The catalog's products: images whose descriptions match once the architecture word is gone
 * are one card, as the console pairs the x86 and Arm builds of an AMI.
 */
export function groupAmiProducts(images: readonly ImageSummary[]): AmiProduct[] {
  const groups = new Map<string, ImageSummary[]>();
  for (const image of images) {
    const key = productKey(image);
    groups.set(key, [...(groups.get(key) ?? []), image]);
  }
  const products = [...groups.entries()].map(([key, group]): AmiProduct => {
    const sorted = [...group].sort((a, b) => architectureRank(a) - architectureRank(b));
    const first = sorted[0] as ImageSummary;
    const osLabel = osLabelOf(first);
    return {
      key,
      title: (first.name ?? first.imageId).replace(ARCHITECTURE_NAME_PART, ''),
      osLabel,
      platform: PLATFORM_BY_OS[osLabel] ?? 'linux',
      osCategory: isWindows(first) ? 'windows' : 'linux',
      freeTierEligible: sorted.some((image) => image.freeTierEligible),
      verifiedProvider: first.ownerAlias === 'amazon',
      variants: sorted.map((image) => ({ image, label: variantLabel(image) })),
    };
  });
  // Amazon Linux first, then the newest builds first
  return products.sort(
    (a, b) =>
      OS_ORDER.indexOf(a.osLabel) - OS_ORDER.indexOf(b.osLabel) ||
      (b.variants[0]?.image.creationDate ?? '').localeCompare(
        a.variants[0]?.image.creationDate ?? '',
      ),
  );
}

function matchesSearch(product: AmiProduct, search: string): boolean {
  const text = search.trim().toLowerCase();
  if (!text) return true;
  const haystack = [
    product.title,
    product.osLabel,
    ...product.variants.flatMap(({ image }) => [image.imageId, image.name, image.description]),
  ];
  return haystack.some((value) => value?.toLowerCase().includes(text));
}

/**
 * The products that pass the search and the Refine results filters. An architecture filter
 * also narrows each card to the variants of those architectures.
 */
export function filterAmiProducts(
  products: readonly AmiProduct[],
  filters: AmiCatalogFilters,
): AmiProduct[] {
  return products.flatMap((product) => {
    if (filters.freeTierOnly && !product.freeTierEligible) return [];
    if (filters.osCategories.length > 0 && !filters.osCategories.includes(product.osCategory)) {
      return [];
    }
    if (!matchesSearch(product, filters.search)) return [];
    const variants =
      filters.architectures.length === 0
        ? product.variants
        : product.variants.filter(({ image }) =>
            filters.architectures.includes(image.architecture ?? ''),
          );
    return variants.length > 0 ? [{ ...product, variants }] : [];
  });
}

/** The architectures that occur in the images, in the console's filter order. */
export function presentArchitectures(images: readonly ImageSummary[]): string[] {
  const present = new Set(images.map((image) => image.architecture));
  return ARCHITECTURE_LABELS.map(([value]) => value).filter((value) => present.has(value));
}
