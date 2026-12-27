# Amazon S3: Access Points

Built without a capture: the pages follow the console's S3 conventions (`s3.md`) and the labels of the S3 user guide.

## Screens

| Screen                    | Playground path                          | API                                             |
| ------------------------- | ---------------------------------------- | ----------------------------------------------- |
| Access Points list        | `/s3/ap`                                 | ListAccessPoints                                |
| Create access point       | `/s3/ap/create` (`?bucket=` presets)     | CreateAccessPoint, PutAccessPointPolicy         |
| Access point page         | `/s3/ap/<name>`                          | GetAccessPoint, policy, policy status, tags     |
| Edit access point policy  | `/s3/ap/<name>/policy/edit`              | PutAccessPointPolicy                            |
| Bucket, Access Points tab | `/s3/buckets/<bucket>?tab=access-points` | ListAccessPoints for the bucket, the same table |

- **List:** columns "Name", "Network origin", "Data source name", "Data source owner account ID", "Access Point alias". Buttons "Copy Access Point alias", "Copy ARN", "Actions" ("Edit access point policy", "Delete") and the primary "Create access point". The bucket tab leaves out "Data source name".
- **Create:** containers "Properties" (Access Point name, Data source, Network origin with "Virtual private cloud (VPC)" and "Internet", VPC ID), "Block Public Access settings for this Access Point" (all on by default), "Access Point policy - optional" and "Tags - optional".
- **Page:** tabs "Properties" (Access Point overview, Tags) and "Permissions" (Permissions overview, Block Public Access settings as read-only checkboxes, Access point policy with Edit and Delete).
- **Delete:** a dialog that asks for the access point's name.

## Access points for directory buckets

Built without a capture, from the labels in the AWS user guide ("Creating access points for directory buckets", "Manage the scope of your access points for directory buckets").

| Screen                              | Playground path                                    | API                                         |
| ----------------------------------- | -------------------------------------------------- | ------------------------------------------- |
| List                                | `/s3/directory-ap`                                 | ListAccessPoints, directory access points   |
| Create                              | `/s3/directory-ap/create` (`?bucket=` presets)     | CreateAccessPoint with Scope                |
| Access point page                   | `/s3/directory-ap/<name>`                          | GetAccessPoint, GetAccessPointScope, policy |
| Edit access point policy            | `/s3/directory-ap/<name>/policy/edit`              | PutAccessPointPolicy                        |
| Edit access point scope             | `/s3/directory-ap/<name>/scope/edit`               | PutAccessPointScope, DeleteAccessPointScope |
| Directory bucket, Access Points tab | `/s3/directory-buckets/<bucket>?tab=access-points` | ListAccessPoints for the bucket             |

- **Side navigation:** "Access points for directory buckets", after "Access Points". The general "Access Points" list leaves out access points of directory buckets, and this list shows only those.
- **Create:** header "Create access point for directory bucket". "Directory bucket" (a bucket of this account), "Access point name" with "Base name"; the full name "<base name>--<zone ID>--xa-s3" shows below it. "Network origin" ("Virtual private cloud (VPC)" or "Internet") and "VPC ID". "Access point scope": "Apply access to the entire bucket" or "Limit the scope of this access point using prefixes or permissions", then "Prefixes" ("Add prefix", "Remove", characters remaining out of 512) and "Permissions" ("Choose data operations": GetObject, GetObjectAttributes, ListMultipartUploadParts, ListBucket, ListBucketMultipartUploads, PutObject, DeleteObject, AbortMultipartUpload). "Tags - optional". The submit button is "Create access point for directory bucket". There is no policy on this page: the guide adds it after the access point exists.
- **Page:** the same tabs as for general purpose buckets. "Permissions" shows "Access point scope" with "Edit" instead of the Block Public Access settings, which are always on for directory buckets.
- **Edit access point scope:** the same scope fields, "Save changes". An empty scope (the entire bucket) removes the scope.

## Emulator behaviour

- The alias works as a bucket name for object requests.
- A refused policy at create would leave the access point behind, so the API deletes it again and answers with the refusal.
- A policy for everyone is refused with 403 AccessDenied while "Block public access to buckets and objects granted through new public bucket or access point policies" is on, for the access point or for the account. The answer says only "Access Denied", so the API reads both settings and names the one that blocks the policy.
- ListAccessPoints answers 400 "No access point attached to this bucket" for a bucket it doesn't know. The API turns that into an empty list.
- The VPC ID is stored without a check that the VPC exists.
- DeleteBucket answers 400 BucketHasAccessPointsAttached while the bucket has access points.
- ListAccessPoints with a data source type (FSx) answers 501, so "Access Points for FSx" is left out.
- ListAccessPointsForDirectoryBuckets answers 501. ListAccessPoints lists directory access points together with the others; their ARNs use `s3express`, which is how the pages tell them apart.
- A request through the access point for a key outside the scope's prefixes, or for an operation that the scope doesn't allow, answers 403 AccessDenied since release 1.0.1407. Earlier releases stored the scope without enforcing it.
- The emulator doesn't enforce the "--<zone ID>--xa-s3" ending of names. Playground always builds the name from the bucket's zone.
- A scope on an access point of a general purpose bucket answers 400 InvalidRequest.
