# Amazon S3: Access Grants

Built without a capture: the pages follow the console's S3 conventions (`s3.md`) and the labels of the S3 user guide.

## Screens

| Screen               | Playground path                       | API                                                                                         |
| -------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------- |
| S3 Access Grants     | `/s3/access-grants`                   | GetAccessGrantsInstance, ListAccessGrants, ListAccessGrantsLocations, resource policy, tags |
| Register location    | `/s3/access-grants/register-location` | CreateAccessGrantsLocation                                                                  |
| Create grant         | `/s3/access-grants/create-grant`      | CreateAccessGrant                                                                           |
| Edit resource policy | `/s3/access-grants/policy/edit`       | PutAccessGrantsInstanceResourcePolicy                                                       |

- **S3 Access Grants:** an account has one instance in each Region, and Playground works in one Region. The page therefore opens the instance directly, without the console's list of Regions. Without an instance it offers "Create S3 Access Grants instance".
- Without an instance, "Register location", "Create grant" and "Edit resource policy" opened by their address show the warning "No S3 Access Grants instance" ("Create an S3 Access Grants instance before you <register a location, create a grant, edit its policy>.") with the link "Open S3 Access Grants", instead of the form.
- **Grants tab:** columns "Grant ID", "Grant scope", "Permission", "Grantee type", "Grantee identifier", "Creation date". Buttons "Delete", "Manage tags" and "Create grant".
- **Locations tab:** columns "Location scope", "Location ID", "IAM role ARN", "Creation date". Buttons "Edit IAM role", "Deregister", "Manage tags" and "Register location".
- **Manage tags** (location or grant): built without a console page. The AWS console has no screen for the tags of one location or grant (the guide sets them with the CLI and API), so Playground uses the "Manage tags" dialog of other S3 resources. The tags load when the dialog opens.
- **Properties tab:** Region, ARN, creation date and tags. **Permissions tab:** "Resource policy".
- **Create grant:** "Grant scope" (Location, Subprefix, "Grant scope is an object", and the resulting scope), then "Permissions and access" (Read, Write, "Grantee identifier type" with Directory user, Directory group, Attribute and IAM principal). An attribute is stored as `aws:TransactionContext/IdentityProvider/<key>=<value>`.
- **Delete** asks for the word "confirm".

## Emulator behaviour

- ListAccessGrantsInstances is not implemented, so the instance is read with GetAccessGrantsInstance, which answers 404 when there is none.
- Associating an IAM Identity Center instance is not implemented. Grants for directory users and groups can still be created.
- Grantees, buckets and roles are not checked: any text is taken as a grantee. The form itself checks the ARN of an IAM principal.
- A grant on the location `s3://` needs a subprefix, otherwise 400.
- An instance with locations and a location with grants can't be deleted (400).
- Tags of a location or a grant are read and changed by its ARN (ListTagsForResource, TagResource, UntagResource), as on AWS.
