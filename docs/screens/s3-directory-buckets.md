# Amazon S3: directory buckets

Built without a capture: the pages follow the console's S3 conventions (`s3.md`) and the labels of the S3 user guide.

## Screens

| Screen             | Playground path                              | API                                     |
| ------------------ | -------------------------------------------- | --------------------------------------- |
| Directory buckets  | `/s3/directory-buckets`                      | ListDirectoryBuckets                    |
| Create bucket      | `/s3/directory-buckets/create`               | CreateBucket, PutBucketEncryption       |
| Bucket page        | `/s3/directory-buckets/<bucket>`             | ListObjectsV2, encryption, policy, tags |
| Edit bucket policy | `/s3/directory-buckets/<bucket>/policy/edit` | PutBucketPolicy                         |

- **List:** the second tab of "Buckets", and its own side navigation item. Columns "Name", "AWS Region", "Availability Zone", "Creation date". Buttons "Copy ARN", "Empty", "Delete" and the primary "Create bucket".
- **Create:** the "Directory" tile of "Bucket type" opens this form. "General configuration" holds "Availability Zone", "Data redundancy" with its acknowledgement and "Bucket base name"; the full name with the suffix `--<zone ID>--x-s3` shows below the field. Then "Default encryption" (SSE-S3 or SSE-KMS) and "Tags - optional".
- **Bucket page:** tabs "Objects" (the table and the buttons of general purpose buckets), "Properties" (Bucket overview, Default encryption, Tags) and "Permissions" (Bucket policy).
- The upload, create folder, delete objects and object pages are the ones of general purpose buckets.
- **Empty** asks for "permanently delete", **Delete** for the bucket's name.

## Emulator behaviour

- Directory buckets exist in the zones `use1-az4`, `use1-az5` and `use1-az6` only. Local Zones are refused.
- ListBuckets returns general purpose buckets only when it is signed for `s3`, and directory buckets when it is signed for `s3express`.
- CreateBucket answers with success for a name that exists and keeps the old settings. The API checks the list first and answers 409.
- PutBucketPolicy refuses the bucket's own ARN (`arn:aws:s3express:...`) as a resource with 400 "Policy has invalid resource". It accepts `"Resource": "*"`, which the edit page says.
- Versioning, object lock, CORS, ACLs, GetBucketTagging and GetPublicAccessBlock answer 405, as on AWS. Tags go through S3 Control with the bucket's ARN.
- Objects report the storage class EXPRESS_ONEZONE.
