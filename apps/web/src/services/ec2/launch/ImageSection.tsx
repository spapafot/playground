import Alert from '@cloudscape-design/components/alert';
import Badge from '@cloudscape-design/components/badge';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import Tiles from '@cloudscape-design/components/tiles';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { groupAmiProducts, type AmiProduct } from '../images/ami-catalog';
import type { ImageSummary } from '../images/images-types';
import { BrowseAmisModal } from './BrowseAmisModal';
import {
  QUICK_START_FAMILIES,
  creationDateOf,
  defaultImageOf,
  familyOf,
  findImageChoice,
  quickStartProducts,
  toProductOption,
  usernameOf,
  variantFor,
  type ImageChoice,
  type QuickStartFamily,
} from './image-choices';
import { DONT_INCLUDE_LABEL, type LaunchSectionProps } from './launch-fields';
import { readRecentImageIds } from './recent-images';

const NOT_INCLUDED_TILE = 'not-included';
const QUICK_START_TAB = 'quick-start';
const TILE_COLUMNS = 4;
// The breakpoints follow the container width, which the Summary column narrows
const TILES_LAYOUT = [{ colspan: { default: 12, xs: 8 } }, { colspan: { default: 12, xs: 4 } }];
const DETAIL_LAYOUT = [
  { colspan: { default: 6, xs: 3 } },
  { colspan: { default: 6, xs: 2 } },
  { colspan: { default: 6, xs: 3 } },
  { colspan: { default: 6, xs: 2 } },
  { colspan: { default: 6, xs: 2 } },
];

interface ImageSectionProps extends Omit<LaunchSectionProps, 'onChange'> {
  products: readonly AmiProduct[];
  /** The chosen AMI, which can be one that the products do not have: an own or a shared one. */
  image: ImageSummary | undefined;
  /** Why an AMI that the form should start with is not there. */
  problem: string | null;
  loading: boolean;
  error: ApiError | null;
  onRetry: () => void;
  /** null is "Don't include in launch template". */
  onSelectImage: (image: ImageSummary | null) => void;
  /** Create launch template's Auto Scaling guidance makes the AMI required. */
  autoScalingGuidance?: boolean;
}

function ImageDetails({
  products,
  choice: { product, variant },
  onSelectImage,
}: {
  products: readonly AmiProduct[];
  choice: ImageChoice;
  onSelectImage: (image: ImageSummary) => void;
}) {
  // An own AMI belongs to no tile, whatever its name says
  const family = products.includes(product) ? familyOf(product) : null;
  const listed = family ? quickStartProducts(products, family) : [];
  const options = (listed.includes(product) ? listed : [product, ...listed]).map((item) =>
    toProductOption(
      item,
      item === product ? variant : variantFor(item, variant.image.architecture),
    ),
  );
  const architectureOptions = product.variants.map((item) => ({
    value: item.image.imageId,
    label: item.label.split(',')[0] ?? item.label,
  }));
  const { image } = variant;

  return (
    <SpaceBetween size="l">
      <FormField label="Amazon Machine Image (AMI)" controlId="launch-ami" stretch>
        <Select
          controlId="launch-ami"
          triggerVariant="option"
          filteringType="auto"
          options={options}
          selectedOption={options.find((option) => option.value === product.key) ?? null}
          onChange={({ detail }) => {
            const next = products.find((item) => item.key === detail.selectedOption.value);
            if (next) onSelectImage(variantFor(next, image.architecture).image);
          }}
        />
      </FormField>
      <FormField label="Description" stretch>
        <Box>
          {image.description ?? '-'}
          <br />
          <br />
          {image.name ?? '-'}
        </Box>
      </FormField>
      <Grid gridDefinition={DETAIL_LAYOUT}>
        <FormField label="Architecture" controlId="launch-ami-architecture">
          {architectureOptions.length > 1 ? (
            <Select
              controlId="launch-ami-architecture"
              options={architectureOptions}
              selectedOption={
                architectureOptions.find((option) => option.value === image.imageId) ?? null
              }
              onChange={({ detail }) => {
                const next = product.variants.find(
                  (item) => item.image.imageId === detail.selectedOption.value,
                );
                if (next) onSelectImage(next.image);
              }}
            />
          ) : (
            <Box>{architectureOptions[0]?.label ?? '-'}</Box>
          )}
        </FormField>
        <FormField label="Boot mode">
          <Box>{image.bootMode ?? '-'}</Box>
        </FormField>
        <FormField label="AMI ID">
          <Box>{image.imageId}</Box>
        </FormField>
        <FormField label="Creation Date">
          <Box>{creationDateOf(image)}</Box>
        </FormField>
        <FormField label="Username" info={<InfoLink topic="Username" />}>
          <Box>{usernameOf(product)}</Box>
        </FormField>
      </Grid>
      {product.verifiedProvider && <Badge color="green">Verified provider</Badge>}
    </SpaceBetween>
  );
}

/** "Application and OS Images (Amazon Machine Image)" of the launch and template forms. */
export function ImageSection({
  mode,
  draft,
  errors,
  products,
  image,
  problem,
  loading,
  error,
  onRetry,
  onSelectImage,
  autoScalingGuidance = false,
}: ImageSectionProps) {
  const [isBrowsing, setIsBrowsing] = useState(false);
  const [search, setSearch] = useState('');
  const [recentImageIds] = useState(readRecentImageIds);
  const [activeTab, setActiveTab] = useState(QUICK_START_TAB);
  const allowsNone = mode === 'template' && !autoScalingGuidance;
  const listedChoice = findImageChoice(products, draft.imageId);
  const choice =
    listedChoice ?? (image && findImageChoice(groupAmiProducts([image]), image.imageId));
  const selectedFamily = familyOf(listedChoice?.product);
  const recentImages = recentImageIds.flatMap((imageId) => {
    const recent = findImageChoice(products, imageId);
    return recent ? [recent] : [];
  });
  const title = 'Application and OS Images (Amazon Machine Image)';

  const quickStartTiles = (
    <Grid gridDefinition={TILES_LAYOUT}>
      <Tiles
        ariaLabel="Quick Start"
        columns={TILE_COLUMNS}
        value={draft.imageId === null && allowsNone ? NOT_INCLUDED_TILE : selectedFamily}
        items={[
          ...(allowsNone ? [{ value: NOT_INCLUDED_TILE, label: DONT_INCLUDE_LABEL }] : []),
          // Without the list of AMIs a tile has nothing to choose, so a click would be lost
          ...QUICK_START_FAMILIES.map((item) => ({
            value: item.family,
            label: item.label,
            disabled: loading,
          })),
        ]}
        onChange={({ detail }) => {
          if (detail.value === NOT_INCLUDED_TILE) {
            onSelectImage(null);
            return;
          }
          const next = defaultImageOf(products, detail.value as QuickStartFamily);
          if (next) onSelectImage(next);
        }}
      />
      {/* The page wraps the sections in a <form>; without formAction="none" this would launch */}
      <Button formAction="none" onClick={() => setIsBrowsing(true)} ariaLabel="Browse more AMIs">
        <SpaceBetween size="xxs">
          <Box fontWeight="bold">Browse more AMIs</Box>
          <Box variant="small">Including AMIs from AWS, Marketplace and the Community</Box>
        </SpaceBetween>
      </Button>
    </Grid>
  );

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic={title} />}
          description={
            <>
              An AMI contains the operating system, application server, and applications for your
              instance. If you don&apos;t see a suitable AMI below, use the search field or choose{' '}
              <b>Browse more AMIs</b>.
            </>
          }
        >
          {autoScalingGuidance ? `${title} - required` : title}
        </Header>
      }
    >
      {error && products.length === 0 ? (
        <ResourceErrorAlert error={error} resourceLabel="AMIs" onRetry={onRetry} />
      ) : (
        <SpaceBetween size="l">
          <FormField errorText={errors.imageId} stretch>
            <Input
              type="search"
              value={search}
              placeholder="Search our full catalog including 1000s of application and OS images"
              ariaLabel="Search our full catalog including 1000s of application and OS images"
              onChange={({ detail }) => setSearch(detail.value)}
              onKeyDown={(event) => {
                if (event.detail.key !== 'Enter') return;
                // Stops the form's implicit submit; the same keypress would otherwise press the
                // modal's close button, which takes the focus when the modal opens
                event.preventDefault();
                setIsBrowsing(true);
              }}
            />
          </FormField>
          <Tabs
            ariaLabel="AMI catalog tabs"
            tabs={[
              ...(recentImages.length > 0
                ? [
                    {
                      id: 'recents',
                      label: 'Recents',
                      content: (
                        <Tiles
                          ariaLabel="Recents"
                          columns={TILE_COLUMNS}
                          value={draft.imageId}
                          items={recentImages.map(({ product, variant }) => ({
                            value: variant.image.imageId,
                            label: product.title,
                            description: variant.image.imageId,
                          }))}
                          onChange={({ detail }) => {
                            const recent = findImageChoice(products, detail.value);
                            if (recent) onSelectImage(recent.variant.image);
                          }}
                        />
                      ),
                    },
                  ]
                : []),
              { id: QUICK_START_TAB, label: 'Quick Start', content: quickStartTiles },
            ]}
            activeTabId={activeTab}
            onChange={({ detail }) => setActiveTab(detail.activeTabId)}
          />
          {loading && <Box color="text-status-inactive">Loading AMIs</Box>}
          {problem && <Alert type="warning">{problem}</Alert>}
          {choice && (
            <ImageDetails products={products} choice={choice} onSelectImage={onSelectImage} />
          )}
        </SpaceBetween>
      )}
      {isBrowsing && (
        <BrowseAmisModal
          products={products}
          loading={loading}
          selectedImageId={draft.imageId}
          initialSearch={search}
          onDismiss={() => setIsBrowsing(false)}
          onSelect={(next) => {
            onSelectImage(next);
            setIsBrowsing(false);
          }}
        />
      )}
    </Container>
  );
}
