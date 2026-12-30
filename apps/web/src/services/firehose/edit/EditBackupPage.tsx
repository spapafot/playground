import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';

import { InfoLink } from '../../../components/InfoLink';
import {
  type BackupValues,
  describeBackup,
  findBackupErrors,
  toBackupValues,
  toEditedBackup,
} from '../fields/backup-values';
import { BackupFields } from '../fields/BackupFields';
import type { S3DeliveryErrors } from '../fields/s3-delivery-values';
import type { Backup } from '../firehose-types';
import { EditStreamPage, findUnknownDestination } from './EditStreamPage';
import { type SectionDefinition, SectionForm } from './SectionForm';

const TITLE = 'Edit backup settings';
const NO_BACKUP: Backup = { mode: 'Disabled', settings: null };

const DEFINITION: SectionDefinition<'backup', BackupValues, S3DeliveryErrors> = {
  section: 'backup',
  label: 'backup settings',
  verb: 'were',
  title: TITLE,
  read: ({ backup }) => backup ?? NO_BACKUP,
  toValues: ({ backup }) => toBackupValues(backup ?? NO_BACKUP),
  toSection: ({ backup }, opened, values) => toEditedBackup(backup ?? NO_BACKUP, opened, values),
  findErrors: findBackupErrors,
  describe: describeBackup,
  groups: [['usesKmsKey', 'kmsKeyArn']],
};

export function EditBackupPage() {
  return (
    <EditStreamPage title={TITLE} findReasonAgainst={findUnknownDestination}>
      {(openedWith) => (
        <SectionForm openedWith={openedWith} definition={DEFINITION}>
          {({ values, opened, change, errors = {} }) => (
            <Container
              header={
                <Header
                  variant="h2"
                  info={<InfoLink topic="Backup settings" />}
                  description="Enabling source record backup ensures that source records can be recovered if record processing transformation does not produce the desired results."
                >
                  Backup settings
                </Header>
              }
            >
              <BackupFields
                values={values}
                errors={errors}
                isHttpEndpoint={openedWith.destination.type === 'HttpEndpoint'}
                isStored={opened.mode !== 'Disabled'}
                onChange={change}
              />
            </Container>
          )}
        </SectionForm>
      )}
    </EditStreamPage>
  );
}
