import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';

import { EmptyState } from '../../../components/EmptyState';
import type { AmiProduct } from '../images/ami-catalog';
import { AmiCatalogBrowser } from '../images/AmiCatalogBrowser';
import type { ImageSummary } from '../images/images-types';

/** The AMI catalog as a dialog. Render it outside a form: the catalog has buttons of its own. */
export function BrowseAmisModal({
  products,
  loading,
  selectedImageId,
  initialSearch,
  onSelect,
  onDismiss,
}: {
  products: readonly AmiProduct[];
  loading: boolean;
  selectedImageId: string | null;
  /** The text typed in the form's search field, which the console carries into the catalog. */
  initialSearch: string;
  onSelect: (image: ImageSummary) => void;
  onDismiss: () => void;
}) {
  return (
    <Modal
      visible
      size="max"
      header="Choose an Amazon Machine Image (AMI)"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <Button variant="link" onClick={onDismiss}>
            Cancel
          </Button>
        </Box>
      }
    >
      <AmiCatalogBrowser
        products={products}
        loading={loading}
        selectedImageId={selectedImageId}
        initialSearch={initialSearch}
        onSelect={onSelect}
        empty={<EmptyState title="No AMIs" description="The emulator has no public AMIs." />}
      />
    </Modal>
  );
}
