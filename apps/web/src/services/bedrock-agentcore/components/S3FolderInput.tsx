import Input from '@cloudscape-design/components/input';
import { type ReactNode, useState } from 'react';

import { BucketBrowser } from '../../../components/S3LocationField';
import { s3Paths } from '../../s3/s3-paths';
import { AGENTCORE_SERVICE_ID } from '../agentcore-api';
import { parseFolderUri } from './s3-folder';
import { SourceActions } from './SourceActions';

interface S3FolderInputProps {
  value: string;
  onChange: (value: string) => void;
  invalid: boolean;
  /** Only where no form field around it names the input. */
  ariaLabel?: string;
  /** More buttons behind "Browse S3". */
  children?: ReactNode;
}

/** The S3 URI of a folder with "View" and "Browse S3" beside it. */
export function S3FolderInput({
  value,
  onChange,
  invalid,
  ariaLabel,
  children,
}: S3FolderInputProps) {
  const [isBrowsing, setIsBrowsing] = useState(false);
  const folder = parseFolderUri(value);
  return (
    <div className="agentcore-source-row">
      <div className="agentcore-source-row__input">
        <Input
          type="search"
          value={value}
          placeholder="s3://bucket/"
          ariaLabel={ariaLabel}
          invalid={invalid}
          onChange={({ detail }) => onChange(detail.value)}
        />
      </div>
      <SourceActions
        viewLabel="View the folder in S3"
        viewHref={folder ? s3Paths.folder(folder.bucket, folder.key) : undefined}
        browseText="Browse S3"
        onBrowse={() => setIsBrowsing(true)}
      />
      {children}
      {isBrowsing && (
        <BucketBrowser
          serviceId={AGENTCORE_SERVICE_ID}
          onDismiss={() => setIsBrowsing(false)}
          onChoose={(uri) => {
            onChange(uri);
            setIsBrowsing(false);
          }}
        />
      )}
    </div>
  );
}
