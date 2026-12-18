import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import {
  CUSTOM_REGISTRY_TAB_ID,
  eventbridgePaths,
  REGISTRY_QUERY_PARAMETER,
  TAB_QUERY_PARAMETER,
} from '../eventbridge-paths';
import { RegistryModal } from './RegistryModal';
import { SchemaKeywordSearch } from './SchemaKeywordSearch';
import { AWS_EVENTS_REGISTRY, type RegistryDetail, type SchemaSummary } from './schema-types';
import {
  useDeleteRegistry,
  useDeleteSchema,
  useRegistries,
  useRegistry,
  useSchemas,
} from './schemas-queries';

const AWS_TAB_ID = 'aws';
const REGISTRY_COLUMNS = 4;

function schemaColumns(registryName: string): TableProps.ColumnDefinition<SchemaSummary>[] {
  return [
    {
      id: 'name',
      header: 'Schema name',
      cell: ({ name }) => (
        <RouterLink href={eventbridgePaths.schema(registryName, name)}>{name}</RouterLink>
      ),
      sortingField: 'name',
      isRowHeader: true,
    },
    {
      id: 'versions',
      header: 'Versions',
      cell: ({ versionCount }) => versionCount,
      sortingField: 'versionCount',
    },
    {
      id: 'modified',
      header: 'Last modified',
      cell: ({ modifiedAt }) => formatDateTime(modifiedAt),
      sortingField: 'modifiedAt',
    },
  ];
}

/** The empty state of a keyword search that found nothing. */
function noKeywordMatch(keywords: string) {
  return {
    emptyTitle: 'No matches',
    emptyDescription: `No schema holds "${keywords}".`,
  };
}

function AwsSchemasTable() {
  const [keywords, setKeywords] = useState('');
  const query = useSchemas(AWS_EVENTS_REGISTRY, keywords);
  return (
    <ResourceTable
      title="AWS event schemas"
      variant="container"
      description="The events that AWS services send. EventBridge keeps this registry; it is read only."
      query={query}
      columnDefinitions={schemaColumns(AWS_EVENTS_REGISTRY)}
      getKey={({ name }) => name}
      getName={({ name }) => name}
      getSearchTexts={({ name }) => [name]}
      filters={<SchemaKeywordSearch onSearch={setKeywords} />}
      emptyTitle="No schemas"
      emptyDescription="The registry of AWS events is empty."
      {...(keywords ? noKeywordMatch(keywords) : {})}
    />
  );
}

interface CustomSchemasTableProps {
  registryName: string;
}

function CustomSchemasTable({ registryName }: CustomSchemasTableProps) {
  const navigate = useNavigate();
  const [keywords, setKeywords] = useState('');
  const query = useSchemas(registryName, keywords);
  const deletion = useDeleteSchema(registryName);
  // Kept apart from the selection, which is gone as soon as the list no longer has the schema
  const [schemaToDelete, setSchemaToDelete] = useState<string | null>(null);
  const openCreate = () => navigate(eventbridgePaths.createSchema(registryName));

  return (
    <>
      <ResourceTable
        title="Schemas"
        variant="container"
        query={query}
        columnDefinitions={schemaColumns(registryName)}
        getKey={({ name }) => name}
        getName={({ name }) => name}
        getSearchTexts={({ name }) => [name]}
        filters={<SchemaKeywordSearch onSearch={setKeywords} />}
        emptyTitle="No schemas"
        emptyDescription="This registry has no schemas yet."
        emptyAction={<Button onClick={openCreate}>Create schema</Button>}
        {...(keywords ? { ...noKeywordMatch(keywords), emptyAction: undefined } : {})}
        isSelectable
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button disabled={!selected} onClick={() => setSchemaToDelete(selected?.name ?? null)}>
              Delete
            </Button>
            <Button variant="primary" onClick={openCreate}>
              Create schema
            </Button>
          </SpaceBetween>
        )}
      />
      {schemaToDelete !== null && (
        <DeleteResourceModal
          resourceType="schema"
          name={schemaToDelete}
          deletion={deletion}
          variables={schemaToDelete}
          onDismiss={() => setSchemaToDelete(null)}
        >
          Every version of the schema is deleted.
        </DeleteResourceModal>
      )}
    </>
  );
}

function registryItems(registry: RegistryDetail) {
  const tagCount = Object.keys(registry.tags).length;
  return [
    { label: 'Registry name', value: registry.name },
    { label: 'ARN', value: <CopyableValue label="ARN" value={registry.arn} /> },
    { label: 'Description', value: registry.description ?? EMPTY_VALUE },
    {
      label: 'Tags',
      value:
        tagCount === 0
          ? EMPTY_VALUE
          : Object.entries(registry.tags)
              .map(([key, value]) => `${key}: ${value}`)
              .join(', '),
    },
  ];
}

interface CustomRegistryTabProps {
  registryName: string;
  onRegistryChange: (registryName: string) => void;
}

function CustomRegistryTab({ registryName, onRegistryChange }: CustomRegistryTabProps) {
  const registries = useRegistries();
  const customRegistries = (registries.data ?? []).filter(({ isAwsManaged }) => !isAwsManaged);
  // The first registry is shown until the user picks one
  const shownName =
    customRegistries.find(({ name }) => name === registryName)?.name ??
    customRegistries[0]?.name ??
    '';
  const registry = useRegistry(shownName);
  const schemas = useSchemas(shownName);
  const deletion = useDeleteRegistry();
  const [modal, setModal] = useState<'create' | 'edit' | null>(null);
  const [registryToDelete, setRegistryToDelete] = useState<string | null>(null);
  const hasSchemas = (schemas.data?.length ?? 0) > 0;

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            description="Registries of your own hold the schemas that you create."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button disabled={!registry.data} onClick={() => setModal('edit')}>
                  Edit registry
                </Button>
                <Button
                  disabled={!registry.data || schemas.isPending || hasSchemas}
                  disabledReason={
                    hasSchemas ? 'Delete the schemas of this registry first.' : undefined
                  }
                  onClick={() => setRegistryToDelete(shownName)}
                >
                  Delete registry
                </Button>
                <Button onClick={() => setModal('create')}>Create registry</Button>
              </SpaceBetween>
            }
          >
            Custom schema registry
          </Header>
        }
      >
        <SpaceBetween size="l">
          {registries.error && (
            <ResourceErrorAlert
              error={registries.error}
              resourceLabel="registries"
              onRetry={() => void registries.refetch()}
            />
          )}
          <FormField label="Registry">
            <Select
              selectedOption={shownName ? { value: shownName, label: shownName } : null}
              options={customRegistries.map(({ name }) => ({ value: name, label: name }))}
              statusType={registries.isPending ? 'loading' : 'finished'}
              loadingText="Loading registries"
              empty="No registries"
              placeholder="Choose a registry"
              onChange={({ detail }) => onRegistryChange(detail.selectedOption.value ?? '')}
            />
          </FormField>
          {registry.data && (
            <KeyValuePairs columns={REGISTRY_COLUMNS} items={registryItems(registry.data)} />
          )}
          {!registries.isPending && customRegistries.length === 0 && (
            <Box color="text-body-secondary">
              Create a registry to hold the schemas of your own events.
            </Box>
          )}
        </SpaceBetween>
      </Container>
      {/* Keyed so that a search of one registry is not carried over to the next */}
      {shownName !== '' && <CustomSchemasTable key={shownName} registryName={shownName} />}
      {modal !== null && (
        <RegistryModal
          registry={modal === 'edit' ? registry.data : undefined}
          onSaved={(name) => {
            setModal(null);
            onRegistryChange(name);
          }}
          onDismiss={() => setModal(null)}
        />
      )}
      {registryToDelete !== null && (
        <DeleteResourceModal
          resourceType="registry"
          name={registryToDelete}
          deletion={deletion}
          variables={registryToDelete}
          onDismiss={() => setRegistryToDelete(null)}
          onDeleted={() => onRegistryChange('')}
        />
      )}
    </SpaceBetween>
  );
}

/** Built without a capture. The open tab and the custom registry are kept in the URL query. */
export function SchemasPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTabId =
    searchParams.get(TAB_QUERY_PARAMETER) === CUSTOM_REGISTRY_TAB_ID
      ? CUSTOM_REGISTRY_TAB_ID
      : AWS_TAB_ID;
  const registryName = searchParams.get(REGISTRY_QUERY_PARAMETER) ?? '';

  function showRegistry(name: string): void {
    const query: Record<string, string> = { [TAB_QUERY_PARAMETER]: CUSTOM_REGISTRY_TAB_ID };
    if (name) query[REGISTRY_QUERY_PARAMETER] = name;
    setSearchParams(query, { replace: true });
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="A schema describes the structure of the events that a bus receives. Generate code bindings from it for your applications."
        >
          Schemas
        </Header>
      }
    >
      <Tabs
        ariaLabel="Schema registries"
        activeTabId={activeTabId}
        onChange={({ detail }) =>
          detail.activeTabId === CUSTOM_REGISTRY_TAB_ID
            ? showRegistry(registryName)
            : setSearchParams({ [TAB_QUERY_PARAMETER]: AWS_TAB_ID }, { replace: true })
        }
        tabs={[
          {
            id: AWS_TAB_ID,
            label: 'AWS event schema registry',
            content: <AwsSchemasTable />,
          },
          {
            id: CUSTOM_REGISTRY_TAB_ID,
            label: 'Custom schema registry',
            content: (
              <CustomRegistryTab registryName={registryName} onRegistryChange={showRegistry} />
            ),
          },
        ]}
      />
    </ContentLayout>
  );
}
