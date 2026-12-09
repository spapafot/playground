import {
  Alert,
  Button,
  DropZone,
  Flex,
  Heading,
  Text,
  TextField,
  VisuallyHidden,
} from '@aws-amplify/ui-react';
import { useRef, useState, type ChangeEvent } from 'react';

import { HEADING_FONT_SIZE, Icon, SelectableCard, SelectableCardGroup } from '../ui';
import { S3PickerDialog } from './S3PickerDialog';
import {
  zipFileProblem,
  type DeployMethod,
  type DeploymentSourceFormValue,
} from './deployment-source-form';
import '../overview/overview.css';
import './deployment-source.css';

const MANUAL_DEPLOYS_GUIDE_URL =
  'https://docs.aws.amazon.com/amplify/latest/userguide/manual-deploys.html';
const ZIP_FILE_TYPES = ['.zip'];

export interface DeploymentSourceFieldsProps {
  value: DeploymentSourceFormValue;
  onChange: (value: DeploymentSourceFormValue) => void;
  /** The "Zip the contents of your build output" alert of the create page. */
  showZipAlert?: boolean;
  /** Shown under the chosen method's field after a failed "Save and deploy". */
  error?: string | null;
}

/** "Method" with Drag and drop, Amazon S3 and Any URL, shared by Create and Deploy updates. */
export function DeploymentSourceFields({
  value,
  onChange,
  showZipAlert = false,
  error,
}: DeploymentSourceFieldsProps) {
  function setMethod(method: string): void {
    onChange({ ...value, method: method as DeployMethod });
  }

  // The console spaces the method cards, the alert and the source field 32px apart.
  return (
    <Flex direction="column" gap="xl">
      <Flex direction="column" gap="medium">
        <Heading level={2} fontSize={HEADING_FONT_SIZE[2]}>
          Method
        </Heading>
        <SelectableCardGroup legend="Choose a source code provider" columns={3}>
          <SelectableCard
            name="selectedManualDeployOption"
            value="upload"
            label="Drag and drop"
            icon="upload"
            checked={value.method === 'upload'}
            onChange={setMethod}
          />
          <SelectableCard
            name="selectedManualDeployOption"
            value="s3"
            label="Amazon S3"
            icon="database"
            checked={value.method === 's3'}
            onChange={setMethod}
          />
          <SelectableCard
            name="selectedManualDeployOption"
            value="url"
            label="Any URL"
            icon="globe"
            checked={value.method === 'url'}
            onChange={setMethod}
          />
        </SelectableCardGroup>
      </Flex>
      {showZipAlert && <ZipAlert />}
      {value.method === 'upload' && (
        <ZipUpload
          file={value.file}
          onFileChange={(file) => onChange({ ...value, file })}
          error={error}
        />
      )}
      {value.method === 's3' && (
        <S3Location
          s3Uri={value.s3Uri}
          onChange={(s3Uri) => onChange({ ...value, s3Uri })}
          error={error}
        />
      )}
      {value.method === 'url' && (
        <TextField
          label="Resource URL"
          name="resourceURL"
          value={value.resourceUrl}
          onChange={(event) => onChange({ ...value, resourceUrl: event.target.value })}
          hasError={Boolean(error)}
          errorMessage={error ?? undefined}
        />
      )}
    </Flex>
  );
}

function ZipAlert() {
  return (
    <Alert variation="info" className="pg-amp-zip-alert">
      <div className="pg-amp-zip-alert__body">
        <Flex direction="column" gap="xs">
          <Heading level={2} className="pg-amp-zip-alert__heading">
            Zip the contents of your build output, not the top level folder
          </Heading>
          <Text>
            Make sure you zip the contents of your build output and not the top level folder. For
            example, if your build output generates a folder named “build” or “public”, first
            navigate into that folder, select all of the contents, and zip it from there.
          </Text>
        </Flex>
        <a
          className="amplify-button pg-amp-outline-link"
          href={MANUAL_DEPLOYS_GUIDE_URL}
          target="_blank"
          rel="noreferrer"
          aria-label="Read more (opens in a new tab)"
        >
          Read more
        </a>
      </div>
    </Alert>
  );
}

interface ZipUploadProps {
  file: File | null;
  onFileChange: (file: File | null) => void;
  error?: string | null;
}

function ZipUpload({ file, onFileChange, error }: ZipUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  function pick(files: readonly File[]): void {
    const [picked] = files;
    if (!picked) {
      return;
    }
    const problem = zipFileProblem(picked);
    setFileError(problem);
    if (!problem) {
      onFileChange(picked);
    }
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>): void {
    pick(Array.from(event.target.files ?? []));
    // Lets the same file be picked again after "Remove".
    event.target.value = '';
  }

  const message = fileError ?? error;
  if (file) {
    return (
      <div className="pg-amp-uploaded">
        <Flex direction="column" gap="medium">
          <Flex alignItems="center" gap="medium">
            <Icon name="folder" size={24} />
            <Text fontWeight="bold">{file.name}</Text>
          </Flex>
          <span className="amplify-status amplify-status--success pg-amp-uploaded__status">
            Uploaded
            <Icon name="check" size={24} />
          </span>
        </Flex>
        <Button
          className="pg-amp-icon-button pg-amp-uploaded__remove"
          data-testid="remove-zip-button"
          onClick={() => onFileChange(null)}
        >
          <Icon name="trash-2" size={24} />
          <span>Remove</span>
        </Button>
      </div>
    );
  }
  return (
    <Flex direction="column" gap="xs">
      <DropZone
        className="pg-amp-dropzone"
        acceptedFileTypes={ZIP_FILE_TYPES}
        onDropComplete={({ acceptedFiles, rejectedFiles }) => {
          if (acceptedFiles.length === 0 && rejectedFiles.length > 0) {
            setFileError('Choose a .zip file.');
            return;
          }
          pick(acceptedFiles);
        }}
      >
        <Flex direction="column" alignItems="center" gap="small">
          <Text>
            Drag and drop your app&apos;s build output directory <strong>as a zip folder</strong>{' '}
            here.
          </Text>
          <Button variation="primary" onClick={() => inputRef.current?.click()}>
            Choose .zip folder
          </Button>
        </Flex>
        <VisuallyHidden>
          <input
            ref={inputRef}
            type="file"
            tabIndex={-1}
            accept={ZIP_FILE_TYPES.join(',')}
            data-testid="zip-file-input"
            onChange={handleInputChange}
          />
        </VisuallyHidden>
      </DropZone>
      {message && (
        <Text variation="error" role="alert">
          {message}
        </Text>
      )}
    </Flex>
  );
}

interface S3LocationProps {
  s3Uri: string;
  onChange: (s3Uri: string) => void;
  error?: string | null;
}

function S3Location({ s3Uri, onChange, error }: S3LocationProps) {
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  return (
    <>
      <Flex gap="small" alignItems="flex-end">
        <TextField
          label="S3 location of objects to host"
          aria-label="Enter S3 Source URI"
          placeholder="S3 Source URI"
          flex="1"
          value={s3Uri}
          onChange={(event) => onChange(event.target.value)}
          hasError={Boolean(error)}
          errorMessage={error ?? undefined}
        />
        <Button variation="primary" onClick={() => setIsPickerOpen(true)}>
          Browse S3
        </Button>
      </Flex>
      <S3PickerDialog
        open={isPickerOpen}
        onClose={() => setIsPickerOpen(false)}
        onChoose={onChange}
      />
    </>
  );
}
