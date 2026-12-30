import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import { InfoLink } from '../../../components/InfoLink';
import type { LocationDraft, LocationErrors } from './cidr-form';

interface CidrLocationFieldsProps {
  value: LocationDraft;
  errors: LocationErrors;
  onChange: (change: Partial<LocationDraft>) => void;
  /** Records name a location, so an edit keeps its name. */
  isNameFixed?: boolean;
}

export function CidrLocationFields({
  value,
  errors,
  onChange,
  isNameFixed = false,
}: CidrLocationFieldsProps) {
  return (
    <SpaceBetween size="m">
      {!isNameFixed && (
        <FormField
          label="CIDR location name"
          constraintText="Up to 16 characters. Valid characters: A-Z, a-z, 0-9, - (hyphen), and _ (underscore)."
          errorText={errors.name}
          stretch
        >
          <Input
            value={value.name}
            spellcheck={false}
            onChange={({ detail }) => onChange({ name: detail.value })}
          />
        </FormField>
      )}
      <FormField
        label="CIDR blocks"
        info={<InfoLink topic="CIDR blocks" />}
        description="Enter multiple CIDR blocks on separate lines."
        errorText={errors.blocksText}
        stretch
      >
        <Textarea
          value={value.blocksText}
          spellcheck={false}
          rows={4}
          placeholder={'192.0.2.0/24\n2001:db8::/32'}
          onChange={({ detail }) => onChange({ blocksText: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}
