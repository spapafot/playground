import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { useHealth } from '../../../../api/queries';
import { JsonBlock } from '../../../../components/JsonBlock';
import type { ServiceRoleChoice } from '../../../../components/service-role';
import { DEFAULT_ACCOUNT_ID } from '../../../../config';
import { EXAMPLE_COLLECTION_NAME, openSearchCommands } from './open-search-commands';
import type { OpenSearchStoreDraft, OpenSearchStoreErrors } from './open-search-store';

interface OpenSearchStoreFieldsProps {
  store: OpenSearchStoreDraft;
  errors: OpenSearchStoreErrors | undefined;
  role: ServiceRoleChoice;
  /** The size of the vectors that the embeddings model writes; null before a model is chosen. */
  dimension: number | null;
  onChange: (store: OpenSearchStoreDraft) => void;
}

interface StoreField {
  id: keyof OpenSearchStoreDraft;
  label: string;
  description: string;
  placeholder: string;
}

const FIELDS: readonly StoreField[] = [
  {
    id: 'collectionArn',
    label: 'Collection ARN',
    description: 'The Amazon Resource Name (ARN) of the vector search collection.',
    placeholder: 'arn:aws:aoss:<region>:<account id>:collection/<collection id>',
  },
  {
    id: 'indexName',
    label: 'Vector index name',
    description: 'The name of the vector index.',
    placeholder: 'my-index',
  },
  {
    id: 'vectorField',
    label: 'Vector field name',
    description: 'The name of the field in which to store vector embeddings for your data sources.',
    placeholder: 'embeddings',
  },
  {
    id: 'textField',
    label: 'Text field name',
    description: 'The name of the field in which to store the raw text from your data sources.',
    placeholder: 'text',
  },
  {
    id: 'metadataField',
    label: 'Bedrock-managed metadata field name',
    description: 'The name of the field in which to store metadata that Amazon Bedrock manages.',
    placeholder: 'bedrock-metadata',
  },
];

/** The ARN of a new role is known before the form makes the role. */
function roleArnOf(role: ServiceRoleChoice, accountId: string): string {
  if (role.mode === 'new') return `arn:aws:iam::${accountId}:role/${role.roleName}`;
  return role.roleArn ?? '';
}

function Requirements({ store, role, dimension }: OpenSearchStoreFieldsProps) {
  const { data: health } = useHealth();
  const roleArn = roleArnOf(role, health?.accountId ?? DEFAULT_ACCOUNT_ID);
  const steps = openSearchCommands({ health, store, dimension, roleArn });
  return (
    <SpaceBetween size="s">
      <Alert type="info" header="What the collection needs first">
        <ul>
          <li>An encryption policy. OpenSearch Serverless makes no collection without one.</li>
          <li>
            A vector index with the fields below. Its vector field needs the vector dimensions of
            the embeddings model{dimension ? ` (${dimension})` : ''}.
          </li>
          <li>
            A data access policy that lets the service role {roleArn} read and write the index.
          </li>
          {role.mode === 'existing' && (
            <li>
              The permission aoss:APIAccessAll on the collection in a policy of this service role.
              AWS refuses the role without it, the emulator does not check it.
            </li>
          )}
        </ul>
        Playground has no pages for OpenSearch Serverless, so use the AWS CLI commands below. The
        emulator does not check that the collection and the index exist: when one is missing, the
        files fail in the first sync, and the vector store can&apos;t be changed later. An index
        with other field names or dimensions works here, but not on AWS.
      </Alert>
      <ExpandableSection headerText="AWS CLI commands">
        <SpaceBetween size="s">
          <Box>
            The commands are for a shell such as Bash and use what you entered in this form. Replace{' '}
            {EXAMPLE_COLLECTION_NAME} with the name of your collection. Leave out what the
            collection has already, for example for another Knowledge Base.
          </Box>
          {steps.map(({ title, command }) => (
            <SpaceBetween key={title} size="xxs">
              <Box variant="awsui-key-label">{title}</Box>
              <JsonBlock text={command} label={title} showCopyButton />
            </SpaceBetween>
          ))}
        </SpaceBetween>
      </ExpandableSection>
    </SpaceBetween>
  );
}

/** An existing index of Amazon OpenSearch Serverless, and what it needs before the form is sent. */
export function OpenSearchStoreFields(props: OpenSearchStoreFieldsProps) {
  const { store, errors, onChange } = props;
  return (
    <SpaceBetween size="m">
      <Requirements {...props} />
      {FIELDS.map(({ id, label, description, placeholder }) => (
        <FormField key={id} label={label} description={description} errorText={errors?.[id]}>
          <Input
            value={store[id]}
            placeholder={placeholder}
            onChange={({ detail }) => onChange({ ...store, [id]: detail.value })}
          />
        </FormField>
      ))}
    </SpaceBetween>
  );
}
