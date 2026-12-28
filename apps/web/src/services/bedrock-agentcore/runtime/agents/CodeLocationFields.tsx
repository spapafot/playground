import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../../api/client';
import { BucketBrowser } from '../../../../components/S3LocationField';
import { formatDateTime } from '../../../../utils/format';
import { s3Api } from '../../../s3/s3-api';
import { s3Paths } from '../../../s3/s3-paths';
import { s3QueryKeys } from '../../../s3/s3-queries';
import type { ObjectVersion } from '../../../s3/s3-types';
import { AGENTCORE_SERVICE_ID } from '../../agentcore-api';
import './agent-form.css';
import { type AgentSourceErrors, type AgentSourceValues, parseObjectUri } from './agent-source';

const ZIP_PATTERN = /\.zip$/i;
/** An object from before its bucket was versioned. */
const NO_VERSION_ID = 'null';
const LATEST_OPTION: SelectProps.Option = { value: '', label: 'Latest version' };

interface CodeLocationFieldsProps {
  values: AgentSourceValues;
  errors: AgentSourceErrors | null;
  onChange: (changes: Partial<AgentSourceValues>) => void;
}

function toVersionOption({ versionId, isLatest, lastModified }: ObjectVersion): SelectProps.Option {
  return {
    value: versionId,
    label: isLatest ? `${versionId} (latest)` : versionId,
    description: formatDateTime(lastModified),
  };
}

function useVersionOptions(location: { bucket: string; key: string } | null) {
  const { bucket = '', key = '' } = location ?? {};
  const { data, isFetching, error } = useQuery<ObjectVersion[], ApiError>({
    queryKey: s3QueryKeys.objectVersions(bucket, key),
    queryFn: () => s3Api.getObjectVersions(bucket, key),
    // Not for every letter of a URI that is still typed
    enabled: ZIP_PATTERN.test(key),
    retry: false,
  });
  const versions = (data ?? []).filter(
    ({ versionId, isDeleteMarker }) => versionId !== NO_VERSION_ID && !isDeleteMarker,
  );
  return { options: [LATEST_OPTION, ...versions.map(toVersionOption)], isFetching, error };
}

/** "S3 URI", "Object version", "View" and "Browse S3" in one row, as the console has them. */
export function CodeLocationFields({ values, errors, onChange }: CodeLocationFieldsProps) {
  const [isBrowsing, setIsBrowsing] = useState(false);
  const { codeUri, codeVersionId } = values;
  const location = parseObjectUri(codeUri);
  const { options, isFetching, error } = useVersionOptions(location);
  const selected = options.find(({ value }) => value === codeVersionId) ?? {
    value: codeVersionId,
    label: codeVersionId,
  };

  return (
    <div className="agent-code-location">
      <div className="agent-code-location__uri">
        <FormField label="S3 URI" errorText={errors?.codeUri} stretch>
          <Input
            type="search"
            value={codeUri}
            placeholder="s3://bucket/"
            invalid={Boolean(errors?.codeUri)}
            // A version belongs to one object
            onChange={({ detail }) => onChange({ codeUri: detail.value, codeVersionId: '' })}
          />
        </FormField>
      </div>
      <div className="agent-code-location__version">
        <FormField label="Object version" stretch>
          <Select
            ariaLabel="Object version"
            selectedOption={location ? selected : null}
            options={options}
            placeholder="Select an option"
            disabled={!location}
            statusType={isFetching ? 'loading' : error ? 'error' : 'finished'}
            loadingText="Loading versions"
            errorText="The versions could not be loaded."
            expandToViewport
            onChange={({ detail }) =>
              onChange({ codeVersionId: detail.selectedOption.value ?? '' })
            }
          />
        </FormField>
      </div>
      <div className="agent-code-location__actions">
        <Button
          formAction="none"
          iconName="external"
          iconAlign="right"
          ariaLabel="View the object in S3"
          disabled={!location}
          target="_blank"
          href={
            location
              ? s3Paths.object(location.bucket, {
                  key: location.key,
                  ...(codeVersionId ? { versionId: codeVersionId } : {}),
                })
              : undefined
          }
        >
          View
        </Button>
        <Button formAction="none" onClick={() => setIsBrowsing(true)}>
          Browse S3
        </Button>
      </div>
      {isBrowsing && (
        <BucketBrowser
          serviceId={AGENTCORE_SERVICE_ID}
          onDismiss={() => setIsBrowsing(false)}
          onChoose={(uri) => {
            onChange({ codeUri: uri, codeVersionId: '' });
            setIsBrowsing(false);
          }}
        />
      )}
    </div>
  );
}
