import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { JsonBlock } from '../../../components/JsonBlock';
import { NotFoundState } from '../../../components/NotFoundState';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { ManagedTags } from '../components/ManagedTags';
import { ResourcePage } from '../components/ResourcePage';
import { eventbridgePaths, VERSION_QUERY_PARAMETER } from '../eventbridge-paths';
import { CodeBindingsModal } from './CodeBindingsModal';
import { ExportSchemaModal } from './ExportSchemaModal';
import { formatJson, formatSchemaType } from './schema-format';
import { AWS_EVENTS_REGISTRY, type SchemaDetail } from './schema-types';
import {
  useDeleteSchema,
  useDeleteSchemaVersion,
  useSchema,
  useSetSchemaTags,
} from './schemas-queries';

const DETAIL_COLUMNS = 3;

type OpenModal = 'code-bindings' | 'export' | 'delete-schema' | 'delete-version' | null;

function registryHref(registryName: string): string {
  return registryName === AWS_EVENTS_REGISTRY
    ? eventbridgePaths.schemas()
    : eventbridgePaths.schemas(registryName);
}

function detailItems(schema: SchemaDetail): KeyValuePairsProps.Item[] {
  return [
    { label: 'Schema name', value: <CopyableValue label="Schema name" value={schema.name} /> },
    {
      label: 'Registry',
      value: (
        <RouterLink href={registryHref(schema.registryName)}>{schema.registryName}</RouterLink>
      ),
    },
    {
      label: 'ARN',
      value: schema.arn ? <CopyableValue label="ARN" value={schema.arn} /> : EMPTY_VALUE,
    },
    { label: 'Description', value: schema.description ?? EMPTY_VALUE },
    { label: 'Schema type', value: formatSchemaType(schema.type) },
    { label: 'Version', value: schema.version },
    { label: 'Version created', value: formatDateTime(schema.versionCreatedAt) },
    { label: 'Last modified', value: formatDateTime(schema.modifiedAt) },
    { label: 'Versions', value: schema.versions.length },
  ];
}

interface SchemaTabsProps {
  schema: SchemaDetail;
  isAwsManaged: boolean;
}

function SchemaTabs({ schema, isAwsManaged }: SchemaTabsProps) {
  const tagging = useSetSchemaTags(schema.registryName, schema.name);
  const definition = {
    id: 'definition',
    label: 'Schema definition',
    content: (
      <Container header={<Header variant="h2">Version {schema.version}</Header>}>
        <JsonBlock label="Schema definition" text={formatJson(schema.content)} showCopyButton />
      </Container>
    ),
  };
  // The registry of AWS events gives its schemas no ARN, so they can't be tagged
  if (isAwsManaged) return <Tabs ariaLabel="Schema" tabs={[definition]} />;
  return (
    <Tabs
      ariaLabel="Schema"
      tabs={[
        definition,
        {
          id: 'tags',
          label: 'Tags',
          content: (
            <ManagedTags
              resourceLabel={`schema ${schema.name}`}
              tags={schema.tags}
              saving={tagging}
            />
          ),
        },
      ]}
    />
  );
}

/** Built without a capture. One version of a schema, the latest unless the URL names one. */
export function SchemaPage() {
  const { registry = '', schema: schemaName = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const requestedVersion = searchParams.get(VERSION_QUERY_PARAMETER) ?? undefined;
  const query = useSchema(registry, schemaName, requestedVersion);
  const schemaDeletion = useDeleteSchema(registry);
  const versionDeletion = useDeleteSchemaVersion(registry, schemaName);
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  // Kept apart from the shown version, which changes once the deleted one is gone
  const [versionToDelete, setVersionToDelete] = useState('');
  const isAwsManaged = registry === AWS_EVENTS_REGISTRY;
  const closeModal = () => setOpenModal(null);

  function showVersion(version: string): void {
    setSearchParams({ [VERSION_QUERY_PARAMETER]: version }, { replace: true });
  }

  if (requestedVersion !== undefined && isNotFound(query.error)) {
    return (
      <NotFoundState
        title="Schema version not found"
        message={`Version ${requestedVersion} of the schema ${schemaName} doesn't exist.`}
        backHref={eventbridgePaths.schema(registry, schemaName)}
        backText="Latest version"
      />
    );
  }

  return (
    <>
      <ResourcePage
        resourceType="schema"
        name={schemaName}
        query={query}
        backHref={registryHref(registry)}
        backText="Schemas"
        renderActions={(schema) => (
          <SpaceBetween direction="horizontal" size="xs">
            {/* A list, as SpaceBetween spaces neither fragments nor their children */}
            {isAwsManaged
              ? [
                  <Button key="export" onClick={() => setOpenModal('export')}>
                    Export
                  </Button>,
                ]
              : [
                  <Button
                    key="delete-version"
                    disabled={schema.versions.length < 2}
                    disabledReason="A schema keeps at least one version. Delete the schema instead."
                    onClick={() => {
                      setVersionToDelete(schema.version);
                      setOpenModal('delete-version');
                    }}
                  >
                    Delete version
                  </Button>,
                  <Button key="delete-schema" onClick={() => setOpenModal('delete-schema')}>
                    Delete schema
                  </Button>,
                  <Button
                    key="edit"
                    onClick={() => navigate(eventbridgePaths.editSchema(registry, schemaName))}
                  >
                    Edit
                  </Button>,
                ]}
            <Button variant="primary" onClick={() => setOpenModal('code-bindings')}>
              Download code bindings
            </Button>
          </SpaceBetween>
        )}
      >
        {(schema) => (
          <SpaceBetween size="l">
            <Container
              header={
                <Header
                  variant="h2"
                  actions={
                    <Select
                      ariaLabel="Version"
                      selectedOption={{ value: schema.version, label: `Version ${schema.version}` }}
                      options={[...schema.versions].reverse().map(({ version }) => ({
                        value: version,
                        label: `Version ${version}`,
                      }))}
                      onChange={({ detail }) => showVersion(detail.selectedOption.value ?? '')}
                    />
                  }
                >
                  Schema details
                </Header>
              }
            >
              <KeyValuePairs columns={DETAIL_COLUMNS} items={detailItems(schema)} />
            </Container>
            <SchemaTabs schema={schema} isAwsManaged={isAwsManaged} />
            {openModal === 'code-bindings' && (
              <CodeBindingsModal
                registryName={registry}
                schemaName={schemaName}
                version={schema.version}
                onDismiss={closeModal}
              />
            )}
            {openModal === 'export' && (
              <ExportSchemaModal
                registryName={registry}
                schemaName={schemaName}
                version={schema.version}
                onDismiss={closeModal}
              />
            )}
          </SpaceBetween>
        )}
      </ResourcePage>
      {openModal === 'delete-version' && (
        <DeleteResourceModal
          resourceType="schema version"
          name={versionToDelete}
          deletion={versionDeletion}
          variables={versionToDelete}
          onDismiss={closeModal}
          onDeleted={() => setSearchParams({}, { replace: true })}
        >
          The other versions of {schemaName} are kept.
        </DeleteResourceModal>
      )}
      {openModal === 'delete-schema' && (
        <DeleteResourceModal
          resourceType="schema"
          name={schemaName}
          deletion={schemaDeletion}
          variables={schemaName}
          onDismiss={closeModal}
          onDeleted={() => navigate(registryHref(registry))}
        >
          Every version of the schema is deleted.
        </DeleteResourceModal>
      )}
    </>
  );
}
