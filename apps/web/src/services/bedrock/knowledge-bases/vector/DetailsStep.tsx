import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import Tiles from '@cloudscape-design/components/tiles';

import { TagsEditor } from '../../../../components/TagsEditor';
import { ServiceRoleField } from '../../components/ServiceRoleField';
import { knowledgeBaseNameConstraint, MAX_DESCRIPTION_LENGTH } from '../knowledge-bases-format';
import { type DetailsErrors, type VectorKnowledgeBaseValues, withName } from './vector-kb-form';

const S3_TYPE = 'S3';

interface DetailsStepProps {
  values: VectorKnowledgeBaseValues;
  errors: DetailsErrors | null;
  onChange: (changes: Partial<VectorKnowledgeBaseValues>) => void;
}

export function DetailsStep({ values, errors, onChange }: DetailsStepProps) {
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">KB details</Header>}>
        <SpaceBetween size="l">
          <FormField
            stretch
            label="KB name"
            constraintText={knowledgeBaseNameConstraint(values.name)}
            errorText={errors?.name}
          >
            <Input
              value={values.name}
              placeholder="Enter name"
              onChange={({ detail }) => onChange(withName(values, detail.value))}
            />
          </FormField>
          <FormField
            stretch
            label={
              <>
                KB description - <i>optional</i>
              </>
            }
            constraintText={`Character count: ${values.description.length}/${MAX_DESCRIPTION_LENGTH}.`}
            errorText={errors?.description}
          >
            <Textarea
              value={values.description}
              ariaLabel="KB description"
              placeholder="Enter description"
              onChange={({ detail }) => onChange({ description: detail.value })}
            />
          </FormField>
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="Certain permissions are necessary to access other services or perform actions in order to create this resource."
          >
            IAM permissions
          </Header>
        }
      >
        <ServiceRoleField
          value={values.role}
          defaultRoleName={values.suggestedRoleName}
          errorText={errors?.role}
          onChange={(role) => onChange({ role })}
        />
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="Select the data source type that you want to configure in the next step. You may add additional data sources once your Knowledge Base is created."
          >
            Choose data source type
          </Header>
        }
      >
        <Tiles
          columns={3}
          ariaLabel="Choose data source type"
          value={S3_TYPE}
          items={[
            {
              value: S3_TYPE,
              label: 'Amazon S3',
              description:
                'Object storage service that stores data as objects within general purpose buckets. Add up to 5 buckets as data sources.',
            },
          ]}
        />
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="A tag is a label that you assign to an AWS resource. Each tag consists of a key and an optional value. You can use tags to search and filter your resources or track your AWS costs."
          >
            Tags
          </Header>
        }
      >
        <TagsEditor
          tags={values.tags}
          keyErrors={errors?.tags ?? []}
          onChange={(tags) => onChange({ tags })}
        />
      </Container>
    </SpaceBetween>
  );
}
