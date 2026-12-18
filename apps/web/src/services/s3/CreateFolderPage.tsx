import './s3-pages.css';

import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../components/FormActions';
import { InfoLink } from '../../components/InfoLink';
import { useNotifications } from '../../shell/notifications';
import { BucketGuard } from './components/BucketGuard';
import {
  BUCKET_DEFAULT_ENCRYPTION,
  isObjectEncryptionValid,
  toObjectEncryption,
} from './encryption/object-encryption';
import {
  ENCRYPTION_DESCRIPTION,
  ObjectEncryptionFields,
} from './encryption/ObjectEncryptionFields';
import { isDirectoryBucketName } from './directory-buckets/directory-bucket-name';
import { s3Paths } from './s3-paths';
import { useCreateFolder, useObjectListing } from './s3-queries';
import { useBucketLocation } from './use-bucket-location';

const FOLDER_DELIMITER = '/';
const NAMING_RULES_URL = 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-keys.html';
/** The console gives the folder name 8 of the 12 grid columns. */
const FOLDER_NAME_COLUMNS = 8;

function validateFolderName(folderName: string): string | null {
  if (folderName.length === 0) {
    return 'Folder name must not be empty.';
  }
  if (folderName.includes(FOLDER_DELIMITER)) {
    return `Folder names can't contain "${FOLDER_DELIMITER}".`;
  }
  return null;
}

function CreateFolderForm({ bucketName, prefix }: { bucketName: string; prefix: string }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createFolder = useCreateFolder(bucketName);
  const [folderName, setFolderName] = useState('');
  const [isValidated, setIsValidated] = useState(false);
  const [encryption, setEncryption] = useState(BUCKET_DEFAULT_ENCRYPTION);
  // S3 would overwrite the folder's marker object, so a taken name is refused first
  const { data: listing } = useObjectListing(bucketName, prefix);
  const folderHref = s3Paths.folder(bucketName, prefix);
  const folderKey = `${prefix}${folderName}${FOLDER_DELIMITER}`;
  const isTaken = listing?.folders.some((folder) => folder.prefix === folderKey) ?? false;
  const currentNameError =
    validateFolderName(folderName) ??
    (isTaken ? `A folder named "${folderName}" already exists here.` : null);
  const nameError = isValidated ? currentNameError : null;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsValidated(true);
    if (currentNameError !== null || !isObjectEncryptionValid(encryption)) {
      return;
    }
    createFolder.mutate(
      { folderKey, encryption: toObjectEncryption(encryption) },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully created folder "${folderName}".` });
          navigate(folderHref);
        },
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        errorText={createFolder.error?.message}
        actions={
          <FormActions
            submitLabel="Create folder"
            isSubmitting={createFolder.isPending}
            onCancel={() => navigate(folderHref)}
          />
        }
      >
        <SpaceBetween size="l">
          <Alert type="info" header="Your bucket policy might block folder creation">
            If your bucket policy prevents uploading objects without specific tags, metadata, or
            access control list (ACL) grantees, you will not be able to create a folder using this
            configuration. Instead, you can use the upload configuration to upload an empty folder
            and specify the appropriate settings.
          </Alert>
          <Container header={<Header variant="h2">Folder</Header>}>
            <FormField
              label="Folder name"
              stretch
              errorText={nameError}
              constraintText={
                <>
                  Folder names can&apos;t contain &quot;/&quot;.{' '}
                  <Link href={NAMING_RULES_URL} external variant="primary" fontSize="inherit">
                    See rules for naming
                  </Link>
                </>
              }
            >
              <Grid gridDefinition={[{ colspan: FOLDER_NAME_COLUMNS }]}>
                <div className="s3-suffixed-input">
                  <div className="s3-suffixed-input__field">
                    <Input
                      value={folderName}
                      placeholder="Enter folder name"
                      ariaLabel="Folder name"
                      ariaRequired
                      autoComplete={false}
                      spellcheck={false}
                      onChange={({ detail }) => setFolderName(detail.value)}
                    />
                  </div>
                  <Box color="text-body-secondary">{FOLDER_DELIMITER}</Box>
                </div>
              </Grid>
            </FormField>
          </Container>
          {/* The console offers no encryption choice for the objects of directory buckets */}
          {!isDirectoryBucketName(bucketName) && (
            <Container
              header={
                <Header
                  variant="h2"
                  info={<InfoLink topic="Server-side encryption" />}
                  description={ENCRYPTION_DESCRIPTION}
                >
                  Server-side encryption
                </Header>
              }
            >
              <SpaceBetween size="l">
                <Alert type="info">
                  The following encryption settings apply only to the folder object and not to
                  sub-folder objects.
                </Alert>
                <ObjectEncryptionFields
                  value={encryption}
                  onChange={setEncryption}
                  purpose="folder"
                  showErrors={isValidated}
                />
              </SpaceBetween>
            </Container>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}

export function CreateFolderPage() {
  const { bucketName, prefix } = useBucketLocation();

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="Create folder" />}
          description={
            'Use folders to group objects in buckets. When you create a folder, S3 creates an ' +
            'object using the name that you specify followed by a slash (/). This object then ' +
            'appears as folder on the console.'
          }
        >
          Create folder
        </Header>
      }
    >
      <BucketGuard bucketName={bucketName}>
        {(bucket) => <CreateFolderForm bucketName={bucket.name} prefix={prefix} />}
      </BucketGuard>
    </ContentLayout>
  );
}
