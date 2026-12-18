import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { canCleanUp, type LifecycleActions } from './lifecycle-draft';
import type { LifecycleSectionProps } from './lifecycle-section-props';
import { TransitionsEditor } from './TransitionsEditor';

const DAYS_CURRENT_LABEL = 'Days after object creation';
const DAYS_NONCURRENT_LABEL = 'Days after objects become noncurrent';
const TRANSITION_CURRENT_TITLE = 'Transition current versions of objects between storage classes';
const TRANSITION_NONCURRENT_TITLE =
  'Transition noncurrent versions of objects between storage classes';
const EXPIRE_CURRENT_TITLE = 'Expire current versions of objects';
const EXPIRE_NONCURRENT_TITLE = 'Permanently delete noncurrent versions of objects';
const CLEAN_UP_TITLE = 'Delete expired object delete markers or incomplete multipart uploads';

const ACTION_OPTIONS: { id: keyof LifecycleActions; label: string; description?: string }[] = [
  {
    id: 'transitionCurrent',
    label: TRANSITION_CURRENT_TITLE,
    description: 'This action will move current versions.',
  },
  {
    id: 'transitionNoncurrent',
    label: TRANSITION_NONCURRENT_TITLE,
    description: 'This action will move noncurrent versions.',
  },
  { id: 'expireCurrent', label: EXPIRE_CURRENT_TITLE },
  { id: 'expireNoncurrent', label: EXPIRE_NONCURRENT_TITLE },
  {
    id: 'cleanUp',
    label: CLEAN_UP_TITLE,
    description: 'These actions are not supported when filtering by object tags or object size.',
  },
];

/** "Lifecycle rule actions": what the rule does; each choice opens its own container. */
export function LifecycleActionChoices({ draft, onChange, errors }: LifecycleSectionProps) {
  return (
    <Container
      header={
        <Header variant="h2" description="Choose the actions you want this rule to perform.">
          Lifecycle rule actions
        </Header>
      }
    >
      <FormField errorText={errors?.actions ?? errors?.cleanUp}>
        <SpaceBetween size="s">
          {ACTION_OPTIONS.map(({ id, label, description }) => (
            <Checkbox
              key={id}
              checked={draft.actions[id]}
              // A chosen action stays changeable when a filter added later rules it out
              disabled={id === 'cleanUp' && !canCleanUp(draft) && !draft.actions.cleanUp}
              description={description}
              onChange={({ detail }) =>
                onChange({ actions: { ...draft.actions, [id]: detail.checked } })
              }
            >
              {label}
            </Checkbox>
          ))}
        </SpaceBetween>
      </FormField>
    </Container>
  );
}

interface ActionContainerProps {
  title: string;
  description?: string;
  children: ReactNode;
}

function ActionContainer({ title, description, children }: ActionContainerProps) {
  return (
    <Container
      header={
        <Header variant="h2" description={description}>
          {title}
        </Header>
      }
    >
      {children}
    </Container>
  );
}

interface NumberFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  errorText: string | undefined;
  constraintText?: string;
}

function NumberField({ label, value, onChange, errorText, constraintText }: NumberFieldProps) {
  return (
    <FormField label={label} errorText={errorText} constraintText={constraintText}>
      <Input value={value} inputMode="numeric" onChange={({ detail }) => onChange(detail.value)} />
    </FormField>
  );
}

function CleanUpFields({ draft, onChange, errors }: LifecycleSectionProps) {
  const { expireCurrent } = draft.actions;
  return (
    <SpaceBetween size="l">
      <FormField
        label="Expired object delete markers"
        description={
          'This action will remove expired object delete markers and may improve performance. An ' +
          'expired object delete marker is removed if all noncurrent versions of an object ' +
          'expire after deleting a versioned object.'
        }
      >
        <Checkbox
          checked={draft.deletesExpiredDeleteMarkers && !expireCurrent}
          disabled={expireCurrent}
          description={
            expireCurrent
              ? 'You cannot enable delete expired object delete markers if you enable expire ' +
                'current versions of objects.'
              : undefined
          }
          onChange={({ detail }) => onChange({ deletesExpiredDeleteMarkers: detail.checked })}
        >
          Delete expired object delete markers
        </Checkbox>
      </FormField>
      <FormField
        label="Incomplete multipart uploads"
        description={
          'This action will stop all incomplete multipart uploads, and the parts associated with ' +
          'the multipart upload will be deleted.'
        }
      >
        <Checkbox
          checked={draft.abortsIncompleteUploads}
          onChange={({ detail }) => onChange({ abortsIncompleteUploads: detail.checked })}
        >
          Delete incomplete multipart uploads
        </Checkbox>
      </FormField>
      {draft.abortsIncompleteUploads && (
        <NumberField
          label="Number of days"
          value={draft.abortIncompleteUploadsDays}
          onChange={(abortIncompleteUploadsDays) => onChange({ abortIncompleteUploadsDays })}
          errorText={errors?.abortIncompleteUploadsDays}
        />
      )}
    </SpaceBetween>
  );
}

function ExpireNoncurrentFields({ draft, onChange, errors }: LifecycleSectionProps) {
  return (
    <SpaceBetween size="l">
      <NumberField
        label={DAYS_NONCURRENT_LABEL}
        value={draft.noncurrentExpirationDays}
        onChange={(noncurrentExpirationDays) => onChange({ noncurrentExpirationDays })}
        errorText={errors?.noncurrentExpirationDays}
      />
      <NumberField
        label="Number of newer versions to retain - optional"
        value={draft.noncurrentExpirationNewerVersions}
        onChange={(noncurrentExpirationNewerVersions) =>
          onChange({ noncurrentExpirationNewerVersions })
        }
        errorText={errors?.noncurrentExpirationNewerVersions}
        constraintText="Can be 1 to 100 versions. All other noncurrent versions will be deleted."
      />
    </SpaceBetween>
  );
}

/** The containers of the chosen actions, with their days and storage classes. */
export function LifecycleActionDetails(props: LifecycleSectionProps) {
  const { draft, onChange, errors } = props;
  const { actions } = draft;
  // An empty wrapper would leave a double gap in the form
  if (!Object.values(actions).some(Boolean)) return null;
  return (
    <SpaceBetween size="l">
      {actions.transitionCurrent && (
        <ActionContainer
          title={TRANSITION_CURRENT_TITLE}
          description={
            'Choose transitions to move current versions of objects between storage classes based ' +
            'on your use case scenario and performance access requirements. These transitions ' +
            'start from when the objects are created and are consecutively applied.'
          }
        >
          <TransitionsEditor
            transitions={draft.transitions}
            onChange={(transitions) => onChange({ transitions })}
            daysLabel={DAYS_CURRENT_LABEL}
            errors={errors?.transitions ?? []}
          />
        </ActionContainer>
      )}
      {actions.transitionNoncurrent && (
        <ActionContainer
          title={TRANSITION_NONCURRENT_TITLE}
          description={
            'Choose transitions to move noncurrent versions of objects between storage classes ' +
            'based on your use case scenario and performance access requirements. These ' +
            'transitions start from when the objects become noncurrent and are consecutively ' +
            'applied.'
          }
        >
          <TransitionsEditor
            transitions={draft.noncurrentTransitions}
            onChange={(noncurrentTransitions) => onChange({ noncurrentTransitions })}
            daysLabel={DAYS_NONCURRENT_LABEL}
            hasNewerVersions
            errors={errors?.noncurrentTransitions ?? []}
          />
        </ActionContainer>
      )}
      {actions.expireCurrent && (
        <ActionContainer
          title={EXPIRE_CURRENT_TITLE}
          description={
            'For version-enabled buckets, Amazon S3 adds a delete marker and the current version ' +
            'of an object is retained as a noncurrent version. For non-versioned buckets, Amazon ' +
            'S3 permanently removes the object.'
          }
        >
          <NumberField
            label={DAYS_CURRENT_LABEL}
            value={draft.expirationDays}
            onChange={(expirationDays) => onChange({ expirationDays })}
            errorText={errors?.expirationDays}
          />
        </ActionContainer>
      )}
      {actions.expireNoncurrent && (
        <ActionContainer
          title={EXPIRE_NONCURRENT_TITLE}
          description={
            'Choose when Amazon S3 permanently deletes specified noncurrent versions of objects.'
          }
        >
          <ExpireNoncurrentFields {...props} />
        </ActionContainer>
      )}
      {actions.cleanUp && (
        <ActionContainer title={CLEAN_UP_TITLE}>
          <CleanUpFields {...props} />
        </ActionContainer>
      )}
    </SpaceBetween>
  );
}
