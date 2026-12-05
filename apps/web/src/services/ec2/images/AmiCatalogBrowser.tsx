import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Divider from '@cloudscape-design/components/divider';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Pagination from '@cloudscape-design/components/pagination';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState, type ReactNode } from 'react';

import type { ApiError } from '../../../api/client';
import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import {
  ARCHITECTURE_LABELS,
  EMPTY_AMI_FILTERS,
  OS_CATEGORY_LABELS,
  filterAmiProducts,
  type AmiCatalogFilters,
  type AmiProduct,
  type AmiVariant,
  type OsCategory,
} from './ami-catalog';
import type { ImageSummary } from './images-types';

const PRODUCTS_PER_PAGE = 50;
const LAYOUT = [{ colspan: { default: 12, s: 3 } }, { colspan: { default: 12, s: 9 } }];
// The console's product row: OS and badges, the AMI, then Select and the architectures
const ROW_LAYOUT = [
  { colspan: { default: 12, s: 2 } },
  { colspan: { default: 12, s: 7 } },
  { colspan: { default: 12, s: 3 } },
];

interface AmiCatalogBrowserProps {
  products: readonly AmiProduct[];
  loading: boolean;
  error?: ApiError | null;
  onRetry?: () => void;
  /** The AMI picked with a card's Select button, or null. */
  selectedImageId: string | null;
  onSelect: (image: ImageSummary) => void;
  /** Shown when there are no products at all. */
  empty: ReactNode;
  /** The search text the browser starts with, for example from the launch form's search field. */
  initialSearch?: string;
}

function toggled<Value>(values: readonly Value[], value: Value, checked: boolean): Value[] {
  return checked ? [...values, value] : values.filter((item) => item !== value);
}

function RefineResults({
  filters,
  architectures,
  onChange,
}: {
  filters: AmiCatalogFilters;
  architectures: readonly string[];
  onChange: (filters: AmiCatalogFilters) => void;
}) {
  return (
    <Container
      header={
        <Header
          variant="h3"
          actions={
            <Button variant="inline-link" onClick={() => onChange(EMPTY_AMI_FILTERS)}>
              Clear all filters
            </Button>
          }
        >
          Refine results
        </Header>
      }
    >
      <SpaceBetween size="m">
        <SpaceBetween direction="horizontal" size="xs">
          <Checkbox
            checked={filters.freeTierOnly}
            onChange={({ detail }) => onChange({ ...filters, freeTierOnly: detail.checked })}
          >
            Free tier only
          </Checkbox>
          <InfoLink topic="Free tier only" />
        </SpaceBetween>
        <SpaceBetween size="xs">
          <Box variant="h4">OS category</Box>
          {OS_CATEGORY_LABELS.map(([category, label]) => (
            <Checkbox
              key={category}
              checked={filters.osCategories.includes(category)}
              onChange={({ detail }) =>
                onChange({
                  ...filters,
                  osCategories: toggled<OsCategory>(filters.osCategories, category, detail.checked),
                })
              }
            >
              {label}
            </Checkbox>
          ))}
        </SpaceBetween>
        <SpaceBetween size="xs">
          <Box variant="h4">Architecture</Box>
          {ARCHITECTURE_LABELS.filter(([value]) => architectures.includes(value)).map(
            ([value, label]) => (
              <Checkbox
                key={value}
                checked={filters.architectures.includes(value)}
                onChange={({ detail }) =>
                  onChange({
                    ...filters,
                    architectures: toggled(filters.architectures, value, detail.checked),
                  })
                }
              >
                {label}
              </Checkbox>
            ),
          )}
        </SpaceBetween>
      </SpaceBetween>
    </Container>
  );
}

function ProductRow({
  product,
  variant,
  isSelected,
  onVariantChange,
  onSelect,
}: {
  product: AmiProduct;
  variant: AmiVariant;
  isSelected: boolean;
  onVariantChange: (variant: AmiVariant) => void;
  onSelect: () => void;
}) {
  const { image } = variant;
  return (
    <Grid gridDefinition={ROW_LAYOUT}>
      <SpaceBetween size="xxs">
        <Box textAlign="center" fontWeight="bold">
          {product.osLabel}
        </Box>
        {product.freeTierEligible && (
          <Box textAlign="center" fontSize="body-s" color="text-status-success">
            Free tier eligible
          </Box>
        )}
        {product.verifiedProvider && (
          <Box textAlign="center" fontSize="body-s" color="text-status-success">
            Verified provider
          </Box>
        )}
      </SpaceBetween>
      <SpaceBetween size="xxs">
        <Box fontWeight="bold">{product.title}</Box>
        <Box variant="small">
          {product.variants
            .map(({ image: twin, label }) => `${twin.imageId} (${label})`)
            .join(' / ')}
        </Box>
        <Box variant="p">{image.description ?? '-'}</Box>
        <SpaceBetween direction="horizontal" size="l">
          <Box variant="small">Platform: {product.platform}</Box>
          <Box variant="small">Root device type: {image.rootDeviceType ?? '-'}</Box>
          <Box variant="small">Virtualization: {image.virtualizationType ?? '-'}</Box>
          <Box variant="small">ENA enabled: {image.enaSupport ? 'Yes' : 'No'}</Box>
        </SpaceBetween>
      </SpaceBetween>
      <SpaceBetween direction="horizontal" size="m">
        <Button
          variant={isSelected ? 'primary' : 'normal'}
          ariaLabel={`Select ${product.title}`}
          onClick={onSelect}
        >
          {isSelected ? 'Selected' : 'Select'}
        </Button>
        <RadioGroup
          ariaLabel={`Architecture of ${product.title}`}
          value={image.imageId}
          items={product.variants.map((item) => ({ value: item.image.imageId, label: item.label }))}
          onChange={({ detail }) => {
            const next = product.variants.find((item) => item.image.imageId === detail.value);
            if (next) onVariantChange(next);
          }}
        />
      </SpaceBetween>
    </Grid>
  );
}

/**
 * The AMI Catalog's search, Refine results and product cards. The launch wizard's
 * "Browse more AMIs" reuses it with useAmiProducts('public').
 */
export function AmiCatalogBrowser({
  products,
  loading,
  error,
  onRetry,
  selectedImageId,
  onSelect,
  empty,
  initialSearch = '',
}: AmiCatalogBrowserProps) {
  const [filters, setFilters] = useState<AmiCatalogFilters>({
    ...EMPTY_AMI_FILTERS,
    search: initialSearch,
  });
  const [pageIndex, setPageIndex] = useState(1);
  // The architecture radio each card shows, by product key
  const [variantChoices, setVariantChoices] = useState<Record<string, string>>({});
  const filtered = filterAmiProducts(products, filters);
  const pagesCount = Math.max(1, Math.ceil(filtered.length / PRODUCTS_PER_PAGE));
  const currentPage = Math.min(pageIndex, pagesCount);
  const pageItems = filtered.slice(
    (currentPage - 1) * PRODUCTS_PER_PAGE,
    currentPage * PRODUCTS_PER_PAGE,
  );
  const architectures = [
    ...new Set(
      products.flatMap((product) => product.variants.map(({ image }) => image.architecture ?? '')),
    ),
  ];

  function variantOf(product: AmiProduct): AmiVariant {
    const chosenId =
      variantChoices[product.key] ??
      product.variants.find(({ image }) => image.imageId === selectedImageId)?.image.imageId;
    return (
      product.variants.find(({ image }) => image.imageId === chosenId) ??
      (product.variants[0] as AmiVariant)
    );
  }

  function changeFilters(next: AmiCatalogFilters): void {
    setFilters(next);
    setPageIndex(1);
  }

  if (error && products.length === 0) {
    return <ResourceErrorAlert error={error} resourceLabel="AMIs" onRetry={() => onRetry?.()} />;
  }

  return (
    <SpaceBetween size="l">
      <Input
        type="search"
        value={filters.search}
        placeholder='Search for an AMI by entering a search term e.g. "Windows"'
        ariaLabel="Search for an AMI"
        onChange={({ detail }) => changeFilters({ ...filters, search: detail.value })}
      />
      <Grid gridDefinition={LAYOUT}>
        <RefineResults filters={filters} architectures={architectures} onChange={changeFilters} />
        <Container
          header={
            <Header
              variant="h2"
              actions={
                <Pagination
                  currentPageIndex={currentPage}
                  pagesCount={pagesCount}
                  onChange={({ detail }) => setPageIndex(detail.currentPageIndex)}
                />
              }
            >
              All products ({filtered.length} filtered, {products.length} unfiltered)
            </Header>
          }
        >
          {loading ? (
            <Box textAlign="center">
              <StatusIndicator type="loading">Loading AMIs</StatusIndicator>
            </Box>
          ) : pageItems.length === 0 ? (
            products.length === 0 ? (
              empty
            ) : (
              <EmptyState
                title="No matches"
                description="No AMIs match the search and filters."
                action={
                  <Button onClick={() => changeFilters(EMPTY_AMI_FILTERS)}>
                    Clear all filters
                  </Button>
                }
              />
            )
          ) : (
            <SpaceBetween size="m">
              {pageItems.map((product, index) => {
                const variant = variantOf(product);
                return (
                  <SpaceBetween key={product.key} size="m">
                    {index > 0 && <Divider />}
                    <ProductRow
                      product={product}
                      variant={variant}
                      isSelected={variant.image.imageId === selectedImageId}
                      onSelect={() => onSelect(variant.image)}
                      onVariantChange={(next) => {
                        setVariantChoices((choices) => ({
                          ...choices,
                          [product.key]: next.image.imageId,
                        }));
                        const isProductSelected = product.variants.some(
                          ({ image }) => image.imageId === selectedImageId,
                        );
                        if (isProductSelected) onSelect(next.image);
                      }}
                    />
                  </SpaceBetween>
                );
              })}
            </SpaceBetween>
          )}
        </Container>
      </Grid>
    </SpaceBetween>
  );
}
