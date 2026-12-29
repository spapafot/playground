import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { useFormFlash } from '../../../shell/use-form-flash';
import { FieldGroup } from '../components/FieldGroup';
import { ValueSelect } from '../components/ValueSelect';
import { findNameError } from '../waf-fields';
import { SCOPE_LABELS } from '../waf-labels';
import { useWafSave } from '../waf-queries';
import type { AddressVersion, Scope } from '../waf-types';
import { ADDRESS_VERSION_LABELS } from './addresses';
import { EntryFields, EntryModeControl, type EntryMode } from './EntryFields';
import { EMPTY_SET_DRAFT, findSetErrors, hasSetErrors, toSetContent } from './set-draft';
import type { SetKind } from './set-kinds';

const SCOPE_OPTIONS = [
  { value: 'REGIONAL', label: SCOPE_LABELS.REGIONAL },
  { value: 'CLOUDFRONT', label: SCOPE_LABELS.CLOUDFRONT },
];
const VERSION_OPTIONS = [
  { value: 'IPV4', label: ADDRESS_VERSION_LABELS.IPV4 },
  { value: 'IPV6', label: ADDRESS_VERSION_LABELS.IPV6 },
];

interface ScopeFieldProps {
  kind: SetKind;
  scope: Scope;
  onChange: (scope: Scope) => void;
}

/** The console has a select on one page and radio buttons on the other. */
function ScopeField({ kind, scope, onChange }: ScopeFieldProps) {
  const choose = (value: string) => onChange(value === 'CLOUDFRONT' ? 'CLOUDFRONT' : 'REGIONAL');
  if (kind.hasAddressVersion) {
    return <ValueSelect label="Scope" value={scope} options={SCOPE_OPTIONS} onChange={choose} />;
  }
  return (
    <FormField label="Scope">
      <RadioGroup
        value={scope}
        items={SCOPE_OPTIONS}
        onChange={({ detail }) => choose(detail.value)}
      />
    </FormField>
  );
}

export function CreateSetPage({ kind }: { kind: SetKind }) {
  const { texts, paths } = kind;
  const navigate = useNavigate();
  const { reportFailure, reportSuccess } = useFormFlash(`create-${kind.collection}`);
  const creation = useWafSave(kind.create);
  const [name, setName] = useState('');
  const [scope, setScope] = useState<Scope>('REGIONAL');
  const [addressVersion, setAddressVersion] = useState<AddressVersion>('IPV4');
  const [draft, setDraft] = useState(EMPTY_SET_DRAFT);
  const [mode, setMode] = useState<EntryMode>('individual');
  const [showErrors, setShowErrors] = useState(false);
  const nameError = findNameError(name);
  const errors = findSetErrors(kind, draft, kind.hasAddressVersion ? addressVersion : null);
  const shownErrors = showErrors ? errors : {};

  function submit(event: FormEvent): void {
    event.preventDefault();
    setShowErrors(true);
    if (nameError || hasSetErrors(errors)) return;
    creation.mutate(
      { name, scope, addressVersion, ...toSetContent(kind, draft) },
      {
        onSuccess: (set) => {
          reportSuccess(`The ${kind.label} ${set.name} was created.`);
          navigate(paths.set(set));
        },
        onError: (error) => reportFailure(error, `Failed to create the ${kind.label}`),
      },
    );
  }

  const modeControl = (
    <EntryModeControl kind={kind} mode={mode} entries={draft.entries} onChange={setMode} />
  );
  const entryFields = (
    <EntryFields
      kind={kind}
      mode={mode}
      entries={draft.entries}
      errors={shownErrors}
      onChange={(entries) => setDraft({ ...draft, entries })}
    />
  );

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header variant="h1" description={texts.createDescription}>
            {`Create ${kind.label}`}
          </Header>
        }
        actions={
          <FormActions
            submitLabel={`Create ${kind.label}`}
            isSubmitting={creation.isPending}
            onCancel={() => navigate(paths.list)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container
            header={
              <Header variant="h2" description={texts.formDescription}>
                {texts.formTitle}
              </Header>
            }
          >
            <SpaceBetween size="l">
              <ScopeField kind={kind} scope={scope} onChange={setScope} />
              <FormField
                label={texts.nameLabel}
                constraintText={texts.nameConstraint}
                errorText={showErrors ? nameError : undefined}
              >
                <Input
                  value={name}
                  placeholder={texts.namePlaceholder}
                  ariaRequired
                  onChange={({ detail }) => setName(detail.value)}
                />
              </FormField>
              <FormField
                label={
                  <>
                    Description - <i>optional</i>
                  </>
                }
                constraintText="The description can have up to 256 characters."
                errorText={shownErrors.description}
              >
                <Textarea
                  value={draft.description}
                  placeholder={texts.descriptionPlaceholder}
                  onChange={({ detail }) => setDraft({ ...draft, description: detail.value })}
                />
              </FormField>
              {kind.hasAddressVersion && (
                <FieldGroup
                  label="IP version"
                  description="All addresses in this IP set must use the same version."
                >
                  <SpaceBetween direction="horizontal" size="m">
                    <Select
                      ariaLabel="IP version"
                      selectedOption={{
                        value: addressVersion,
                        label: ADDRESS_VERSION_LABELS[addressVersion],
                      }}
                      options={VERSION_OPTIONS}
                      onChange={({ detail }) =>
                        setAddressVersion(detail.selectedOption.value === 'IPV6' ? 'IPV6' : 'IPV4')
                      }
                    />
                    {modeControl}
                  </SpaceBetween>
                </FieldGroup>
              )}
              {kind.hasAddressVersion && entryFields}
            </SpaceBetween>
          </Container>
          {!kind.hasAddressVersion && (
            <Container
              header={
                <Header variant="h2" description={texts.entriesDescription} actions={modeControl}>
                  {texts.entries}
                </Header>
              }
            >
              {entryFields}
            </Container>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}
