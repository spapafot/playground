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

## Emulator behaviour

- The alias works as a bucket name for object requests.
- A refused policy at create would leave the access point behind, so the API deletes it again and answers with the refusal.
- A policy for everyone is refused with 403 AccessDenied while "Block public access to buckets and objects granted through new public bucket or access point policies" is on, for the access point or for the account.
- ListAccessPoints answers 400 "No access point attached to this bucket" for a bucket it doesn't know. The API turns that into an empty list.
- The VPC ID is stored without a check that the VPC exists.
- DeleteBucket answers 400 BucketHasAccessPointsAttached while the bucket has access points.
- ListAccessPoints with a data source type (FSx) answers 501, so "Access Points for FSx" is left out.
