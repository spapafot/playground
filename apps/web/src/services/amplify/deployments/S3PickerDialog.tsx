import { Button, Flex, Text } from '@aws-amplify/ui-react';
import { useState } from 'react';

import { useBuckets } from '../../../api/queries';
import { useObjectListing } from '../../s3/s3-queries';
import { AmplifyDialog, ErrorState, Icon, LoadingState } from '../ui';

const ZIP_EXTENSION = /\.zip$/i;
/** The console's picker table fills its dialog's 700 px whatever the bucket names. */
const PICKER_DIALOG_WIDTH = 700;

export interface S3PickerDialogProps {
  open: boolean;
  onClose: () => void;
  /** Called with s3://<bucket>/<prefix>/ or s3://<bucket>/<key>.zip. */
  onChoose: (s3Uri: string) => void;
}

/** "Choose the S3 location of objects to host": the buckets, then prefixes and .zip objects. */
export function S3PickerDialog(props: S3PickerDialogProps) {
  // Each opening starts again at the bucket list.
  return props.open ? <OpenS3PickerDialog {...props} /> : null;
}

interface PickerLocation {
  bucket: string | null;
  prefix: string;
}

const ROOT: PickerLocation = { bucket: null, prefix: '' };

function OpenS3PickerDialog({ onClose, onChoose }: S3PickerDialogProps) {
  const [location, setLocation] = useState<PickerLocation>(ROOT);
  const [selected, setSelected] = useState<string | null>(null);

  function open(next: PickerLocation): void {
    setLocation(next);
    setSelected(null);
  }

  function choose(): void {
    if (selected) {
      onChoose(selected);
      onClose();
    }
  }

  return (
    <AmplifyDialog
      open
      onClose={onClose}
      heading="Choose the S3 location of objects to host"
      width={PICKER_DIALOG_WIDTH}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variation="primary" isDisabled={selected === null} onClick={choose}>
            Choose prefix
          </Button>
        </>
      }
    >
      <Flex direction="column" gap="medium">
        <PickerBreadcrumbs location={location} onOpen={open} />
        {location.bucket === null ? (
          <BucketRows onOpen={(bucket) => open({ bucket, prefix: '' })} />
        ) : (
          <ObjectRows
            bucket={location.bucket}
            prefix={location.prefix}
            selected={selected}
            onSelect={setSelected}
            onOpen={(prefix) => open({ bucket: location.bucket, prefix })}
          />
        )}
      </Flex>
    </AmplifyDialog>
  );
}

function PickerBreadcrumbs({
  location,
  onOpen,
}: {
  location: PickerLocation;
  onOpen: (location: PickerLocation) => void;
}) {
  const crumbs: { text: string; target: PickerLocation }[] = [{ text: 'S3 buckets', target: ROOT }];
  if (location.bucket !== null) {
    const bucket = location.bucket;
    crumbs.push({ text: bucket, target: { bucket, prefix: '' } });
    let prefix = '';
    for (const segment of location.prefix.split('/').filter(Boolean)) {
      prefix = `${prefix}${segment}/`;
      crumbs.push({ text: segment, target: { bucket, prefix } });
    }
  }
  return (
    <nav aria-label="S3 location" className="pg-amp-picker__crumbs">
      {crumbs.map((crumb, index) => {
        const isCurrent = index === crumbs.length - 1;
        return (
          <span key={`${crumb.target.bucket ?? ''}/${crumb.target.prefix}`}>
            {index > 0 && <Icon name="chevron-right" size={14} />}
            {isCurrent && crumbs.length > 1 ? (
              <span aria-current="location" className="pg-amp-picker__crumb-current">
                {crumb.text}
              </span>
            ) : (
              <button
                type="button"
                className="pg-amp-picker__crumb"
                onClick={() => onOpen(crumb.target)}
              >
                {crumb.text}
              </button>
            )}
          </span>
        );
      })}
    </nav>
  );
}

function BucketRows({ onOpen }: { onOpen: (bucket: string) => void }) {
  const buckets = useBuckets();
  if (buckets.isPending) {
    return <LoadingState text="Loading buckets" />;
  }
  if (buckets.isError) {
    return <ErrorState error={buckets.error} onRetry={() => void buckets.refetch()} />;
  }
  if (buckets.data.length === 0) {
    return <Text>No buckets</Text>;
  }
  return (
    <ul className="pg-amp-picker__rows" aria-label="Buckets">
      {buckets.data.map((bucket) => (
        <li key={bucket.name}>
          <button
            type="button"
            className="pg-amp-picker__row pg-amp-picker__row--button"
            onClick={() => onOpen(bucket.name)}
          >
            <Icon name="folder" size={18} />
            <span className="pg-amp-picker__name">{bucket.name}</span>
            <Icon name="chevron-right" size={18} />
          </button>
        </li>
      ))}
    </ul>
  );
}

interface ObjectRowsProps {
  bucket: string;
  prefix: string;
  selected: string | null;
  onSelect: (s3Uri: string) => void;
  onOpen: (prefix: string) => void;
}

function ObjectRows({ bucket, prefix, selected, onSelect, onOpen }: ObjectRowsProps) {
  const listing = useObjectListing(bucket, prefix);
  if (listing.isPending) {
    return <LoadingState text="Loading objects" />;
  }
  if (listing.isError) {
    return <ErrorState error={listing.error} onRetry={() => void listing.refetch()} />;
  }
  const folders = listing.data.folders.map((folder) => folder.prefix);
  const zips = listing.data.objects
    .map((object) => object.key)
    .filter((key) => key !== prefix && ZIP_EXTENSION.test(key));
  if (folders.length === 0 && zips.length === 0) {
    return <Text>No objects</Text>;
  }
  const rows = [
    ...folders.map((key) => ({ key, isFolder: true })),
    ...zips.map((key) => ({ key, isFolder: false })),
  ];
  return (
    <ul className="pg-amp-picker__rows" aria-label="Objects">
      {rows.map(({ key, isFolder }) => {
        const name = key.slice(prefix.length);
        const s3Uri = `s3://${bucket}/${key}`;
        const isSelected = selected === s3Uri;
        return (
          <li key={key} className="pg-amp-picker__row" data-selected={isSelected || undefined}>
            <label className="pg-amp-picker__select">
              <input
                type="radio"
                name="s3-picker-location"
                aria-label={`Select ${name}`}
                checked={isSelected}
                onChange={() => onSelect(s3Uri)}
              />
              <Icon name={isFolder ? 'folder' : 'file'} size={18} />
              <span className="pg-amp-picker__name">{name}</span>
            </label>
            {isFolder && (
              <button
                type="button"
                className="pg-amp-picker__open"
                aria-label={`Open ${name}`}
                onClick={() => onOpen(key)}
              >
                <Icon name="chevron-right" size={18} />
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
