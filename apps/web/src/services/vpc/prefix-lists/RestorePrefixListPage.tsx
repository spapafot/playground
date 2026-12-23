import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { EditResourceForm } from '../components/EditResourceForm';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { prefixListPaths } from '../vpc-paths';
import { RESTORE_TITLE } from './prefix-list-pages';
import { usePrefixList, useRestorePrefixList } from './prefix-lists-queries';
import { PrefixListEntriesTable } from './PrefixListEntriesTable';
import { VersionSelect } from './VersionSelect';

const VERSION_CONTROL_ID = 'restore-prefix-list-version';

interface RestoreFormProps {
  prefixListId: string;
  currentVersion: number;
}

function RestoreForm({ prefixListId, currentVersion: loadedVersion }: RestoreFormProps) {
  // The version on the page, so entries that came in meanwhile are not replaced unseen
  const [currentVersion] = useState(loadedVersion);
  const [version, setVersion] = useState<number | null>(null);
  return (
    <EditResourceForm
      flashId={`vpc-restore-${prefixListId}`}
      update={useRestorePrefixList(prefixListId)}
      toInput={() => (version === null ? null : { version, currentVersion })}
      successText={`Prefix list ${prefixListId} has the entries of version ${version} again.`}
      failureHeader="Failed to restore prefix list"
      returnPath={prefixListPaths.details(prefixListId)}
      submitLabel={RESTORE_TITLE}
    >
      {(showErrors) => {
        const errorText = showErrors && version === null ? 'Select a version.' : undefined;
        return [
          <Container key="version" header={<Header variant="h2">Version to restore</Header>}>
            <FormField
              label="Prefix list version"
              description={`The entries of this version replace the ones of version ${currentVersion}, as a new version.`}
              controlId={VERSION_CONTROL_ID}
              errorText={errorText}
            >
              <VersionSelect
                controlId={VERSION_CONTROL_ID}
                lastVersion={currentVersion - 1}
                selectedVersion={version}
                invalid={errorText !== undefined}
                onChange={setVersion}
              />
            </FormField>
          </Container>,
          version !== null && (
            <PrefixListEntriesTable key="entries" prefixListId={prefixListId} version={version} />
          ),
        ];
      }}
    </EditResourceForm>
  );
}

export function RestorePrefixListPage() {
  const { prefixListId = '' } = useParams();
  return (
    <ResourceDetailLayout
      id={prefixListId}
      heading={RESTORE_TITLE}
      resourceType="prefix list"
      query={usePrefixList(prefixListId)}
      listHref={prefixListPaths.list}
      listTitle="Managed prefix lists"
    >
      {({ version }) =>
        version !== null && version > 1 ? (
          <RestoreForm prefixListId={prefixListId} currentVersion={version} />
        ) : (
          <Alert type="info">The prefix list has no earlier version.</Alert>
        )
      }
    </ResourceDetailLayout>
  );
}
