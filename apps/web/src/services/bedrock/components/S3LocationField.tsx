import {
  S3LocationField as SharedS3LocationField,
  type S3LocationFieldProps,
} from '../../../components/S3LocationField';

/** The shared S3 location field, listing buckets through /api/bedrock/s3-buckets. */
export function S3LocationField(props: Omit<S3LocationFieldProps, 'serviceId'>) {
  return <SharedS3LocationField {...props} serviceId="bedrock" />;
}
