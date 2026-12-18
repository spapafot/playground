# Amazon S3: directory buckets

Built without a capture: the pages follow the console's S3 conventions (`s3.md`) and the labels of the S3 user guide.

## Screens

| Screen                  | Playground path                                                             | API                                                        |
| ----------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Directory buckets       | `/s3/directory-buckets`                                                     | ListDirectoryBuckets                                       |
| Create bucket           | `/s3/directory-buckets/create`                                              | CreateBucket, PutBucketEncryption                          |
| Bucket page             | `/s3/directory-buckets/<bucket>`                                            | ListObjectsV2, encryption, policy, tags                    |
| Edit bucket policy      | `/s3/directory-buckets/<bucket>/policy/edit`                                | PutBucketPolicy                                            |
| Request metrics filters | `/s3/directory-buckets/<bucket>?tab=metrics`                                | List/Put/DeleteBucketMetricsConfiguration                  |
| Lifecycle rule          | `/s3/directory-buckets/<bucket>/lifecycle/create`, `/lifecycle/<rule>/edit` | Get/PutBucketLifecycleConfiguration, DeleteBucketLifecycle |

- **List:** the second tab of "Buckets", and its own side navigation item. Columns "Name", "AWS Region", "Availability Zone", "Creation date". Buttons "Copy ARN", "Empty", "Delete" and the primary "Create bucket".
- **Create:** the "Directory" tile of "Bucket type" opens this form. "General configuration" holds "Availability Zone", "Data redundancy" with its acknowledgement and "Bucket base name"; the full name with the suffix `--<zone ID>--x-s3` shows below the field. Then "Default encryption" (SSE-S3 or SSE-KMS) and "Tags - optional".
- **Bucket page:** tabs "Objects" (the table and the buttons of general purpose buckets), "Properties" (Bucket overview, Default encryption, Tags), "Permissions" (Bucket policy), "Management" (Lifecycle rules) and "Access Points" (the access points of the bucket, see the Access Points spec).
- **Metrics, Request metrics:** built without a capture, from the AWS user guide. The console shows charts and a "Request metrics" tab with "Create filter": "Filter name" and "Filter scope" ("This filter applies to all objects in the bucket" or "Limit the scope of this filter using directory or access point"). Playground shows the filters table ("Filter name", "Filter scope") with "Delete" and "Create filter", and the scope option reads "Limit the scope of this filter using a directory". No charts.
- **Management, Lifecycle rules:** built without a capture. The AWS console has no lifecycle screen for directory buckets (the guide sets them with the CLI, SDKs and API), so the screen follows the general purpose bucket's lifecycle pages. Table columns "Lifecycle rule name", "Status", "Scope", "Expire current versions of objects", "Delete incomplete multipart uploads"; buttons "Edit", "Delete", "Actions" ("Enable", "Disable") and the primary "Create lifecycle rule".
- **Create lifecycle rule / Edit lifecycle rule** (`/s3/directory-buckets/<bucket>/lifecycle/create`, `/lifecycle/<rule>/edit`): "Lifecycle rule configuration" with "Lifecycle rule name", "Choose a rule scope" ("Limit the scope of this rule using one or more filters" or "Apply to all objects in the bucket"), "Prefix" and "Object size" ("Specify minimum object size", "Specify maximum object size", in bytes). "Lifecycle rule actions": "Expire current versions of objects" with "Days after object creation", and "Delete incomplete multipart uploads" with "Number of days". Buttons "Create rule" or "Save changes".
- The upload, create folder, delete objects and object pages are the ones of general purpose buckets, without what directory buckets don't have (built without a capture). Their breadcrumbs start with "Directory buckets" and the bucket's own page, and the side navigation highlights "Directory buckets":
  - Upload: no "Permissions" section, and "Properties" ("Specify encryption settings, checksums, and metadata.") without the storage class table and the tags. Objects get the bucket's own storage class, Express One Zone. "Destination details" shows only "Default encryption type".
  - Object page: the "Properties" tab only, without "Object management overview", the tags table, "Object Lock" and the storage class's "Edit". A link to the Permissions or Versions tab opens Properties. The ARN is the bucket's `arn:aws:s3express:<region>:<account id>:bucket/<bucket>` followed by the key, and the "Object URL" (and "Copy URL") uses the zonal endpoint, `https://<bucket>.s3express-<zone ID>.<region>.amazonaws.com/<key>`.
  - "Actions" and "Object actions": no "Initiate restore", "Edit storage class", "Edit tags" or "Make public using ACL".
- **Empty** asks for "permanently delete", **Delete** for the bucket's name.

## Emulator behaviour

- Directory buckets exist in the zones `use1-az4`, `use1-az5` and `use1-az6` only. Local Zones are refused.
- ListBuckets returns general purpose buckets only when it is signed for `s3`, and directory buckets when it is signed for `s3express`.
- CreateBucket answers with success for a name that exists and keeps the old settings. The API checks the list first and answers 409.
- PutBucketPolicy refuses the bucket's own ARN (`arn:aws:s3express:...`) as a resource with 400 "Policy has invalid resource". It accepts `"Resource": "*"`, which the edit page says.
- Versioning, object lock, CORS, ACLs, GetBucketTagging and GetPublicAccessBlock answer 405, as on AWS. Tags go through S3 Control with the bucket's ARN.
- The emulator answers a request for an object on the zonal host name (`<bucket>.s3express-<zone ID>.<region>.amazonaws.com`) like AWS: Access Denied without credentials. Directory buckets can't be public, so the Object URL doesn't open the object in either.
- Objects report the storage class EXPRESS_ONEZONE. Uploads and copies into a directory bucket take that storage class or none: STANDARD answers 400 InvalidStorageClass, and so does EXPRESS_ONEZONE in a general purpose bucket.
- Object ACLs, object tags, Object Lock and RestoreObject answer 501 ("This bucket does not support ..."). The console's copies therefore skip the ACL of the source and the destination when either is a directory bucket. CopyObject itself works within and across bucket types, with metadata, encryption (also DSSE-KMS) and website redirect settings.
- Request metrics filters: a filter for the whole bucket, a prefix or a tag is stored, and a second put with the same name replaces it. A filter by access point ARN answers 400 MalformedXML, and a name with a space answers 400. Deleting a missing filter answers 404. No metrics reach CloudWatch.
- Lifecycle: expiration in days, a prefix filter, object size filters and deleting incomplete multipart uploads are stored. Transitions, tag filters, noncurrent version rules and expiration on a date answer 501. Deleting incomplete uploads together with a size filter, two rules with one ID, 0 days and a rule without an action answer 400; the API checks the same first. An empty rule list answers 400 MalformedXML, so removing the last rule deletes the configuration. Whether the emulator really expires objects wasn't observed.
