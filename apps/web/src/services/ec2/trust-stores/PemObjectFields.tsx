import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { ApiError } from '../../../api/client';
import { fieldErrorOf } from '../../../api/field-error';
import { S3LocationField } from '../../../components/S3LocationField';
import { s3Paths } from '../../s3/s3-paths';
import type { PemObjectInput } from './trust-stores-api';

const S3_URI_PATTERN = /^s3:\/\/[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]\/.+$/;
/** The API reads and checks every file, and names the field of the file it refuses. */
const REFUSED_FILE_ISSUE = /(?:^|[ .])(?:s3Uri|objectVersion): /;
/** The Elastic Load Balancing quota per trust store. */
const MAX_REVOCATION_LISTS = 30;

/** What the two fields hold while the user types. */
export interface PemObjectDraft {
  s3Uri: string;
  objectVersion: string;
}

export const EMPTY_PEM_OBJECT: PemObjectDraft = { s3Uri: '', objectVersion: '' };

export function validateS3Uri(uri: string): string | undefined {
  return S3_URI_PATTERN.test(uri.trim())
    ? undefined
    : 'Enter an S3 URI such as s3://bucket/prefix/object.';
}

export function toPemObjectInput({ s3Uri, objectVersion }: PemObjectDraft): PemObjectInput {
  return { s3Uri: s3Uri.trim(), objectVersion: objectVersion.trim() || undefined };
}

export type PemObjectErrors = Partial<Record<keyof PemObjectDraft, string>>;

export function isFileRefused(error: ApiError | null): boolean {
  return error instanceof ApiError && REFUSED_FILE_ISSUE.test(error.message);
}

/**
 * What is wrong with the fields of a file, or with the file itself once the API has read it: the
 * latter as long as the fields still name the file that was sent. The path leads to the file when
 * the request names several.
 */
export function pemObjectErrors(
  draft: PemObjectDraft,
  answer?: { error: ApiError | null; sent: PemObjectInput | undefined; path?: string },
): PemObjectErrors {
  const s3Uri = validateS3Uri(draft.s3Uri);
  if (s3Uri) return { s3Uri };
  const input = toPemObjectInput(draft);
  const isSent =
    answer?.sent?.s3Uri === input.s3Uri && answer.sent.objectVersion === input.objectVersion;
  if (!answer || !isSent || !isFileRefused(answer.error)) return {};
  const { error, path = '' } = answer;
  return {
    s3Uri: fieldErrorOf(error, `${path}s3Uri`),
    objectVersion: fieldErrorOf(error, `${path}objectVersion`),
  };
}

interface PemObjectFieldsProps {
  value: PemObjectDraft;
  onChange: (value: PemObjectDraft) => void;
  errors: PemObjectErrors;
  /** Sets the fields of one file apart from those of the others in the same form. */
  labelSuffix?: string;
}

/** "S3 URI" with "Browse S3", and "Object version - optional". */
export function PemObjectFields({
  value,
  onChange,
  errors,
  labelSuffix = '',
}: PemObjectFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label="S3 URI"
        constraintText="Format: s3://bucket/prefix/object"
        errorText={errors.s3Uri}
        stretch
      >
        <S3LocationField
          serviceId="ec2"
          ariaLabel={`S3 URI${labelSuffix}`}
          placeholder="s3://bucket/prefix/object"
          value={value.s3Uri}
          onChange={(s3Uri) => onChange({ ...value, s3Uri })}
        />
      </FormField>
      <FormField
        label={
          <>
            Object version - <i>optional</i>
          </>
        }
        description="Leave empty to use the latest version of the object."
        errorText={errors.objectVersion}
      >
        <Input
          ariaLabel={`Object version${labelSuffix}`}
          value={value.objectVersion}
          onChange={({ detail }) => onChange({ ...value, objectVersion: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}

/** Opens in a new tab, so the values of the form stay. */
export function CreateS3BucketLink() {
  return (
    <Link href={s3Paths.createBucket} external externalIconAriaLabel="Opens in a new tab">
      Create S3 bucket
    </Link>
  );
}

interface RevocationsSectionProps {
  revocations: PemObjectDraft[];
  onChange: (revocations: PemObjectDraft[]) => void;
  /** One entry per list. */
  errors: PemObjectErrors[];
}

/** "Revocations - optional" of the create page: one or more certificate revocation lists. */
export function RevocationsSection({ revocations, onChange, errors }: RevocationsSectionProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Certificate revocation lists (CRLs) contain certificates that you don't want to connect to your network, typically for security reasons."
        >
          Revocations - <i>optional</i>
        </Header>
      }
    >
      <FormField
        label="Certificate revocation list"
        description="Choose the location where your certificate revocation list (CRL) is currently stored. The ELB service will get the PEM formatted file once. This URI isn't saved in the trust store configuration."
        stretch
      >
        <SpaceBetween size="l">
          <CreateS3BucketLink />
          {revocations.map((revocation, index) => {
            const labelSuffix = ` of CRL ${index + 1}`;
            return (
              <SpaceBetween key={index} size="s">
                <PemObjectFields
                  value={revocation}
                  onChange={(next) =>
                    onChange(
                      revocations.map((item, position) => (position === index ? next : item)),
                    )
                  }
                  errors={errors[index] ?? {}}
                  labelSuffix={labelSuffix}
                />
                <Button
                  formAction="none"
                  ariaLabel={`Remove CRL ${index + 1}`}
                  onClick={() =>
                    onChange(revocations.filter((_item, position) => position !== index))
                  }
                >
                  Remove
                </Button>
              </SpaceBetween>
            );
          })}
          <Button
            formAction="none"
            disabled={revocations.length >= MAX_REVOCATION_LISTS}
            onClick={() => onChange([...revocations, EMPTY_PEM_OBJECT])}
          >
            Add new CRL
          </Button>
        </SpaceBetween>
      </FormField>
    </Container>
  );
}
