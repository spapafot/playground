import Container from '@cloudscape-design/components/container';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { EMPTY_VALUE } from '../../../../config';
import type { BatchJobForm } from './batch-job-form';
import { STORAGE_CLASS_OPTIONS } from './storage-class-options';

type ReviewItem = { label: string; value: string };

function objectListItems(form: BatchJobForm): ReviewItem[] {
  if (form.manifestSource === 'csv') {
    return [
      { label: 'Object list source', value: 'Existing manifest file (CSV)' },
      { label: 'Manifest object', value: form.manifestUri },
      { label: 'Manifest includes version IDs', value: form.hasVersionIds ? 'Yes' : 'No' },
    ];
  }
  return [
    { label: 'Object list source', value: 'Generated object list' },
    { label: 'Source bucket', value: form.sourceBucket },
    { label: 'Object key prefix', value: form.keyPrefix || EMPTY_VALUE },
    { label: 'Object key suffix', value: form.keySuffix || EMPTY_VALUE },
    { label: 'Object key substring', value: form.keySubstring || EMPTY_VALUE },
    {
      label: 'Save generated object list',
      value: form.savesObjectList ? form.objectListBucket : 'No',
    },
  ];
}

function operationItems(form: BatchJobForm): ReviewItem[] {
  switch (form.operation) {
    case 'copy': {
      const storageClass = STORAGE_CLASS_OPTIONS.find(({ value }) => value === form.storageClass);
      return [
        { label: 'Operation', value: 'Copy' },
        { label: 'Copy destination', value: form.targetUri },
        { label: 'Storage class', value: storageClass?.label ?? EMPTY_VALUE },
      ];
    }
    case 'invokeLambda':
      return [
        { label: 'Operation', value: 'Invoke AWS Lambda function' },
        { label: 'Lambda function', value: form.functionArn },
      ];
    case 'replaceTags':
      return [
        { label: 'Operation', value: 'Replace all object tags' },
        {
          label: 'New tags',
          value: form.objectTags.map(({ key, value }) => `${key}=${value}`).join(', '),
        },
      ];
    case 'deleteTags':
      return [{ label: 'Operation', value: 'Delete all object tags' }];
  }
}

function optionItems(form: BatchJobForm): ReviewItem[] {
  return [
    { label: 'Description', value: form.description || EMPTY_VALUE },
    { label: 'Priority', value: form.priority },
    { label: 'Completion report', value: form.hasReport ? form.reportUri : 'Disabled' },
    {
      label: 'IAM role',
      value:
        form.role.mode === 'new'
          ? `${form.role.roleName} (new role)`
          : (form.role.roleArn ?? EMPTY_VALUE),
    },
    {
      label: 'Tags',
      value: form.tags.map(({ key, value }) => `${key}=${value}`).join(', ') || EMPTY_VALUE,
    },
  ];
}

interface ReviewStepProps {
  form: BatchJobForm;
  onEdit: (stepIndex: number) => void;
}

export function ReviewStep({ form, onEdit }: ReviewStepProps) {
  const sections = [
    { title: 'Object list', items: objectListItems(form) },
    { title: 'Operation', items: operationItems(form) },
    { title: 'Additional options', items: optionItems(form) },
  ];

  return (
    <SpaceBetween size="l">
      {sections.map(({ title, items }, stepIndex) => (
        <Container
          key={title}
          header={
            <Header
              variant="h2"
              actions={
                <Button ariaLabel={`Edit ${title}`} onClick={() => onEdit(stepIndex)}>
                  Edit
                </Button>
              }
            >
              {title}
            </Header>
          }
        >
          <KeyValuePairs columns={3} items={items} />
        </Container>
      ))}
    </SpaceBetween>
  );
}
