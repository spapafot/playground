import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { EditFunctionForm } from '../components/EditFunctionForm';
import { lambdaPaths } from '../lambda-paths';
import { useConnectDatabase, useDatabaseOptions, type DatabaseKey } from './rds-databases-api';

const AVAILABLE_STATUS = 'available';

/** "Connect to RDS database": joins the database's VPC and opens its port to the function. */
export function ConnectDatabasePage() {
  const { name: functionName = '' } = useParams();
  const mutation = useConnectDatabase(functionName);
  const databases = useDatabaseOptions();
  const [selected, setSelected] = useState<DatabaseKey | null>(null);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const options: SelectProps.Option[] = (databases.data ?? []).map((database) => ({
    // An instance and a cluster may share a name
    value: `${database.kind}:${database.identifier}`,
    label: database.identifier,
    description: `${database.engine}, ${database.kind === 'cluster' ? 'cluster' : 'DB instance'}`,
    disabled: database.status !== AVAILABLE_STATUS,
    disabledReason: `The database is ${database.status}.`,
  }));

  function select(value: string | undefined): void {
    const database = databases.data?.find((item) => `${item.kind}:${item.identifier}` === value);
    setSelected(database ? { kind: database.kind, identifier: database.identifier } : null);
  }

  function getInput(): DatabaseKey | undefined {
    setIsSubmitted(true);
    return selected ?? undefined;
  }

  return (
    <EditFunctionForm
      functionName={functionName}
      title="Connect to RDS database"
      submitLabel="Create"
      backPath={lambdaPaths.function(functionName, 'configure', 'rdsDatabases')}
      mutation={mutation}
      getInput={getInput}
      successMessage={`The function ${functionName} is connected to ${selected?.identifier ?? ''}.`}
    >
      <Container
        header={
          <Header variant="h2" info={<InfoLink topic="Connect to RDS database" />}>
            Configure database
          </Header>
        }
      >
        <SpaceBetween size="l">
          <FormField
            label="RDS database"
            description="Choose an existing database. The function joins its VPC."
            errorText={isSubmitted && !selected ? 'Choose a database.' : undefined}
          >
            <Select
              selectedOption={
                selected
                  ? (options.find(
                      ({ value }) => value === `${selected.kind}:${selected.identifier}`,
                    ) ?? null)
                  : null
              }
              options={options}
              placeholder="Choose a database"
              empty="No databases"
              statusType={
                databases.isPending ? 'loading' : databases.isError ? 'error' : 'finished'
              }
              loadingText="Loading databases"
              errorText="Databases couldn't be loaded"
              ariaLabel="RDS database"
              onChange={({ detail }) => select(detail.selectedOption.value)}
            />
          </FormField>
          <Alert type="info" header="What Lambda changes">
            Lambda adds the permissions for a VPC to the execution role and creates two security
            groups: one for the function, and one that lets the function reach the database&apos;s
            port.
          </Alert>
        </SpaceBetween>
      </Container>
    </EditFunctionForm>
  );
}
