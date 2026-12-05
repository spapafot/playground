import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import TokenGroup from '@cloudscape-design/components/token-group';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import type { TagMutability } from '../ecr-types';
import { validateExclusionDraft, type TagMutabilityValues } from './repository-form-model';

import '../ecr-inline-row.css';

interface TagMutabilitySectionProps {
  values: TagMutabilityValues;
  /** The filter field's error after a submit; "Add filter" shows its own. */
  submitError: string | null;
  onChange: (changes: Partial<TagMutabilityValues>) => void;
}

const FILTER_CONSTRAINT =
  'Filters must only contain letters, numbers, and special characters (._*-). Each filter is limited to 128 characters, 2 wildcards (*), and you can add up to 5 filters in the exclusion list.';

/**
 * The create form's "Image tag settings", also used by Edit repository. As in the console, one
 * filter field sits next to "Add filter"; the added filters are listed under it.
 */
export function TagMutabilitySection({ values, submitError, onChange }: TagMutabilitySectionProps) {
  const [addError, setAddError] = useState<string | null>(null);
  const isMutable = values.tagMutability === 'MUTABLE';
  const exclusionsLabel = isMutable ? 'Mutable tag exclusions' : 'Immutable tag exclusions';

  function addFilter(): void {
    const draft = values.exclusionDraft.trim();
    const error = draft ? validateExclusionDraft(values) : 'Enter a filter to add.';
    setAddError(error);
    if (error === null) {
      onChange({ exclusionFilters: [...values.exclusionFilters, draft], exclusionDraft: '' });
    }
  }

  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="Image tag mutability" />}>
          Image tag settings
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField label="Image tag mutability" description="Choose the tag mutability setting.">
          <RadioGroup
            value={values.tagMutability}
            onChange={({ detail }) => onChange({ tagMutability: detail.value as TagMutability })}
            items={[
              { value: 'MUTABLE', label: 'Mutable', description: 'Image tags can be overwritten.' },
              {
                value: 'IMMUTABLE',
                label: 'Immutable',
                description: "Image tags can't be overwritten.",
              },
            ]}
          />
        </FormField>
        <FormField
          label={exclusionsLabel}
          description={
            isMutable
              ? "Tags that match these filters will be immutable (can't be overwritten). Using wildcards (*) will match zero or more image tag characters."
              : 'Tags that match these filters will be mutable (can be overwritten). Using wildcards (*) will match zero or more image tag characters.'
          }
          constraintText={FILTER_CONSTRAINT}
          errorText={addError ?? submitError ?? undefined}
          stretch
        >
          <SpaceBetween size="xs">
            <div className="playground-ecr-inline-row">
              <div className="playground-ecr-inline-grow">
                <Input
                  value={values.exclusionDraft}
                  ariaLabel={exclusionsLabel}
                  invalid={(addError ?? submitError) !== null}
                  onChange={({ detail }) => {
                    setAddError(null);
                    onChange({ exclusionDraft: detail.value });
                  }}
                  onKeyDown={(event) => {
                    // Enter adds the filter instead of submitting the whole form
                    if (event.detail.key !== 'Enter') return;
                    event.preventDefault();
                    addFilter();
                  }}
                />
              </div>
              <Button formAction="none" onClick={addFilter}>
                Add filter
              </Button>
            </div>
            {values.exclusionFilters.length > 0 && (
              <TokenGroup
                items={values.exclusionFilters.map((filter) => ({
                  label: filter,
                  dismissLabel: `Remove filter ${filter}`,
                }))}
                onDismiss={({ detail }) =>
                  onChange({
                    exclusionFilters: values.exclusionFilters.filter(
                      (_, index) => index !== detail.itemIndex,
                    ),
                  })
                }
              />
            )}
          </SpaceBetween>
        </FormField>
      </SpaceBetween>
    </Container>
  );
}
