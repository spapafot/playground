import FormField from '@cloudscape-design/components/form-field';
import Tiles from '@cloudscape-design/components/tiles';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { directoryBucketPaths } from '../directory-buckets/directory-buckets-paths';
import { s3Paths } from '../s3-paths';

const TILE_COLUMNS = 2;

type BucketType = 'general-purpose' | 'directory';

const CREATE_PATHS: Record<BucketType, string> = {
  'general-purpose': s3Paths.createBucket,
  directory: directoryBucketPaths.create,
};

/** The "Bucket type" choice. Each type has its own form, so a choice opens that page. */
export function BucketTypeTiles({ value }: { value: BucketType }) {
  const navigate = useNavigate();

  return (
    <FormField label="Bucket type" info={<InfoLink topic="Bucket type" />} stretch>
      <Tiles
        value={value}
        columns={TILE_COLUMNS}
        ariaLabel="Bucket type"
        onChange={({ detail }) => navigate(CREATE_PATHS[detail.value as BucketType])}
        items={[
          {
            value: 'general-purpose',
            label: 'General purpose',
            description:
              'Recommended for most use cases and access patterns. General purpose buckets are ' +
              'the original S3 bucket type. They allow a mix of storage classes that redundantly ' +
              'store objects across multiple Availability Zones.',
          },
          {
            value: 'directory',
            label: 'Directory',
            description:
              'Recommended for specialized low-latency use cases supported by AWS Availability ' +
              'Zones or data residency use cases supported by AWS Local Zones.',
          },
        ]}
      />
    </FormField>
  );
}
