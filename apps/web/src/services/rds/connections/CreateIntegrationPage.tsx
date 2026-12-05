import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { RouterLink } from '../../../components/RouterLink';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { type TagDraft, validateTags } from '../../../utils/tags';
import { formatEngine } from '../rds-format';
import { rdsPaths } from '../rds-paths';
import { useDbClusters, useDbInstances } from '../rds-queries';
import { useCreateIntegration } from './connections-queries';
import {
  DataFilterField,
  integrationIdentityErrors,
  IntegrationIdentitySection,
  TARGET_ARN_MIN,
} from './zero-etl/IntegrationFields';

/** The engines a zero-ETL integration can replicate from; MariaDB is not one. */
const SOURCE_ENGINES = new Set(['aurora-mysql', 'aurora-postgresql', 'mysql', 'postgres']);

interface SourceOption {
  arn: string;
  id: string;
  engine: string;
  kind: 'cluster' | 'instance';
}

/** Create zero-ETL integration (built without a capture; one page instead of the wizard). */
export function CreateIntegrationPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createIntegration = useCreateIntegration();
  const instances = useDbInstances();
  const clusters = useDbClusters();
  const [identity, setIdentity] = useState({ name: '', description: '' });
  const [sourceArn, setSourceArn] = useState<string | null>(null);
  const [dataFilter, setDataFilter] = useState('');
  const [targetArn, setTargetArn] = useState('');
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const sources: SourceOption[] = [
    ...(clusters.data ?? [])
      .filter((cluster) => SOURCE_ENGINES.has(cluster.engine))
      .map((cluster) => ({
        arn: cluster.arn,
        id: cluster.id,
        engine: cluster.engine,
        kind: 'cluster' as const,
      })),
    ...(instances.data ?? [])
      .filter((instance) => instance.clusterId === null && SOURCE_ENGINES.has(instance.engine))
      .map((instance) => ({
        arn: instance.arn,
        id: instance.id,
        engine: instance.engine,
        kind: 'instance' as const,
      })),
  ];
  const source = sources.find((option) => option.arn === sourceArn) ?? null;
  const tagErrors = validateTags(tags);
  const errors = {
    ...integrationIdentityErrors(identity),
    source: source ? null : 'Choose a source database.',
    target:
      targetArn.trim().startsWith('arn:') && targetArn.trim().length >= TARGET_ARN_MIN
        ? null
        : 'Enter the ARN of the target data warehouse (at least 20 characters).',
    tags: tagErrors.some((error) => error !== null) ? 'Fix the tags.' : null,
  };
  const shownErrors = hasSubmitted ? errors : null;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (!source || Object.values(errors).some((error) => error !== null)) return;
    createIntegration.mutate(
      {
        name: identity.name,
        description: identity.description.trim() || undefined,
        sourceArn: source.arn,
        targetArn: targetArn.trim(),
        dataFilter: dataFilter.trim() || undefined,
        tags: tags.map((tag) => ({ key: tag.key.trim(), value: tag.value })),
      },
      {
        onSuccess: (integration) => {
          notify({
            type: 'success',
            content: (
              <>
                Successfully created zero-ETL integration {integration.name}.{' '}
                <RouterLink href={rdsPaths.integration(integration.name)}>
                  View integration
                </RouterLink>
              </>
            ),
          });
          navigate(rdsPaths.zeroEtl);
        },
        onError: (error) => reportError(error, 'Failed to create zero-ETL integration'),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Create zero-ETL integration</Header>}
        actions={
          <FormActions
            submitLabel="Create zero-ETL integration"
            isSubmitting={createIntegration.isPending}
            onCancel={() => navigate(rdsPaths.zeroEtl)}
          />
        }
      >
        <SpaceBetween size="l">
          <IntegrationIdentitySection
            values={identity}
            onChange={(changes) => setIdentity((current) => ({ ...current, ...changes }))}
            errors={shownErrors}
          />
          <Container header={<Header variant="h2">Source</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Source database"
                description="An Aurora DB cluster, or an RDS for MySQL or PostgreSQL DB instance."
                errorText={shownErrors?.source}
              >
                <Select
                  selectedOption={
                    source
                      ? {
                          value: source.arn,
                          label: source.id,
                          description: formatEngine(source.engine),
                        }
                      : null
                  }
                  placeholder="Choose a source database"
                  filteringType="auto"
                  statusType={instances.isPending || clusters.isPending ? 'loading' : 'finished'}
                  loadingText="Loading databases"
                  empty="No databases that support zero-ETL integrations"
                  options={sources.map((option) => ({
                    value: option.arn,
                    label: option.id,
                    description: formatEngine(option.engine),
                    tags: [option.kind === 'cluster' ? 'DB cluster' : 'DB instance'],
                  }))}
                  onChange={({ detail }) => setSourceArn(detail.selectedOption.value ?? null)}
                />
              </FormField>
              <DataFilterField value={dataFilter} onChange={setDataFilter} />
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="Playground has no Amazon Redshift. Enter the ARN of a Redshift Serverless namespace or a provisioned cluster; the emulator does not check it and no data is replicated."
              >
                Target
              </Header>
            }
          >
            <FormField
              label="Target data warehouse ARN"
              constraintText="At least 20 characters."
              errorText={shownErrors?.target}
            >
              <Input
                value={targetArn}
                placeholder="arn:aws:redshift-serverless:us-east-1:000000000000:namespace/..."
                onChange={({ detail }) => setTargetArn(detail.value)}
              />
            </FormField>
          </Container>
          <Container header={<Header variant="h2">Tags</Header>}>
            <TagsEditor tags={tags} onChange={setTags} keyErrors={hasSubmitted ? tagErrors : {}} />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
