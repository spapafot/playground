export interface WebAcl {
  id: string;
  name: string;
  arn: string;
  /** "CLOUDFRONT" for distributions and Amplify apps, "REGIONAL" for everything else. */
  scope: 'REGIONAL' | 'CLOUDFRONT';
  description: string | null;
}
