import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import type { StyleAsset } from '../../applications-types';
import { ElementsPreview } from './ElementsPreview';
import { previewValues } from './preview-styles';
import { SignInPreview } from './SignInPreview';
import type { StyleMode } from './style-settings';
import type { StyleDraft } from './use-style-draft';

type PreviewPage = 'sign-in' | 'elements';

/** Drawn by Playground from the settings; the pages that the emulator serves do not use them. */
export function StylePreview({
  draft,
  mode,
  assets,
  onModeChange,
}: {
  draft: StyleDraft;
  mode: StyleMode;
  assets: readonly StyleAsset[];
  onModeChange: (mode: StyleMode) => void;
}) {
  const [page, setPage] = useState<PreviewPage>('sign-in');
  const values = previewValues(draft, mode, assets);
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Shows your changes before you save them. The color fields change the mode that you choose here."
        >
          Preview
        </Header>
      }
    >
      <SpaceBetween size="m">
        <SpaceBetween direction="horizontal" size="m">
          <SegmentedControl
            label="Color mode"
            selectedId={mode}
            options={[
              { id: 'light', text: 'Light mode' },
              { id: 'dark', text: 'Dark mode' },
            ]}
            onChange={({ detail }) => onModeChange(detail.selectedId as StyleMode)}
          />
          <SegmentedControl
            label="Preview page"
            selectedId={page}
            options={[
              { id: 'sign-in', text: 'Sign-in page' },
              { id: 'elements', text: 'Page elements' },
            ]}
            onChange={({ detail }) => setPage(detail.selectedId as PreviewPage)}
          />
        </SpaceBetween>
        {page === 'sign-in' ? (
          <SignInPreview values={values} />
        ) : (
          <ElementsPreview values={values} />
        )}
        <Box color="text-body-secondary" fontSize="body-s">
          The preview shows the images of this style. An image that Cognito provides is left out.
        </Box>
      </SpaceBetween>
    </Container>
  );
}
