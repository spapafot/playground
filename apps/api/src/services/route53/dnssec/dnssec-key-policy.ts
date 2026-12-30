const ACCOUNT_ID = '000000000000';
const DNSSEC_PRINCIPAL = { Service: 'dnssec-route53.amazonaws.com' };

/** What Route 53 needs of a customer managed key to sign with it, as its guide gives it. */
export const DNSSEC_KEY_POLICY = JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    {
      Sid: 'Enable IAM User Permissions',
      Effect: 'Allow',
      Principal: { AWS: `arn:aws:iam::${ACCOUNT_ID}:root` },
      Action: 'kms:*',
      Resource: '*',
    },
    {
      Sid: 'Allow Route 53 DNSSEC Service',
      Effect: 'Allow',
      Principal: DNSSEC_PRINCIPAL,
      Action: ['kms:DescribeKey', 'kms:GetPublicKey', 'kms:Sign'],
      Resource: '*',
      Condition: {
        StringEquals: { 'aws:SourceAccount': ACCOUNT_ID },
        ArnLike: { 'aws:SourceArn': 'arn:aws:route53:::hostedzone/*' },
      },
    },
    {
      Sid: 'Allow Route 53 DNSSEC to CreateGrant',
      Effect: 'Allow',
      Principal: DNSSEC_PRINCIPAL,
      Action: 'kms:CreateGrant',
      Resource: '*',
      Condition: { Bool: { 'kms:GrantIsForAWSResource': true } },
    },
  ],
});
