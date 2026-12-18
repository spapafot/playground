# Amazon S3: IAM Access Analyzer for S3

Built without a capture: the page follows the console's S3 conventions (`s3.md`) and the labels of the S3 user guide. The text of "External access summary" comes from the saved bucket list.

## Screens

| Screen                                 | Playground path                        | API                                                                                      |
| -------------------------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------- |
| IAM Access Analyzer for S3             | `/s3/access-analyzer`                  | ListAnalyzers, CreateAnalyzer, DeleteAnalyzer, ListFindings, bucket PutPublicAccessBlock |
| Bucket list, "External access summary" | `/s3/buckets`                          | ListAnalyzers, ListFindings                                                              |
| Bucket page, "Permissions overview"    | `/s3/buckets/<bucket>?tab=permissions` | ListAnalyzers, ListFindings                                                              |

- **Analyzer:** the console sends the user to IAM to create an account analyzer. Playground has no IAM Access Analyzer pages, so "Create analyzer" and "Delete analyzer" sit on this page. Without an analyzer the page shows only "Create analyzer".
- **Public access findings** and **Cross-account access findings:** columns "Bucket name", "Shared through", "Status", "Access level" (List, Read, Write, Permissions, Tagging), "External principal" and "Last updated". One row per finding, and a bucket can have several.
- **Block all public access:** button above the public findings, confirmed with the word "confirm". It turns on the four settings of the bucket. The column "Block all public access" (On or Off) is Playground's own: see below.
- **Warning** with the number of public buckets, and **Download report** (CSV with the columns of the page).
- **External access summary:** expandable section above the bucket table with the numbers of the Region. It appears only when an analyzer exists. "Account snapshot" is left out: the emulator records no storage metrics.
- **Permissions overview** of a bucket: "Access finding", next to Playground's "Access" (see `s3.md`). Without open findings it reads "Access findings are provided by IAM external access analyzers." as in the saved bucket page, which adds a "Learn more" link to the AWS documentation that Playground leaves out. With findings (built without a capture) it lists one warning per finding, "Public access: <access levels>" or "Cross-account access: <access levels>". Public findings of a bucket that blocks public access are left out, as in the counts. Below it the link "View analyzer for <region>" opens this page.

## Emulator behaviour

- Findings follow every change of a bucket policy at once. ACLs and access point policies produce no findings.
- A public finding stays active after Block Public Access is turned on. In AWS it would be resolved. The page shows the setting in its own column and leaves such buckets out of the counts.
- Removing the policy or deleting the bucket resolves the finding. Resolved findings leave the list, as in the console.
- UpdateFindings is not implemented, so there is no "Archive" and no "Mark as active". Findings archived by an archive rule show the status "Archived".
- ListFindings returns actions without access levels. Playground derives the levels from the S3 action list.
- An account has one account analyzer in each Region. A second one is refused with ServiceQuotaExceededException.
