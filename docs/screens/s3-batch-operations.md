# Amazon S3: Batch Operations

Built without a capture: the pages follow the console's S3 conventions (`s3.md`) and the labels of the S3 user guide.

## Screens

| Screen     | Playground path   | API                                                       |
| ---------- | ----------------- | --------------------------------------------------------- |
| Jobs list  | `/s3/jobs`        | ListJobs                                                  |
| Create job | `/s3/jobs/create` | CreateJob, HeadObject for the manifest ETag, IAM roles    |
| Job page   | `/s3/jobs/<id>`   | DescribeJob, UpdateJobStatus, UpdateJobPriority, job tags |

- **List:** columns "Job ID", "Status", "Description", "Operation", "Date created", "Total objects", "% Complete", "Total failed (rate)", "Priority", newest first, with a status filter. A job that waits for its confirmation shows "Awaiting your confirmation to run" in the list and the filter too, as on the job page. Buttons "Run job", "Update priority", "Cancel job" and the primary "Create job". The list refreshes by itself while a job is moving.
- **Create job:** four steps. "Choose object list" (a generated list with prefix, suffix and substring filters, or a CSV manifest), "Choose operation", "Configure additional options" (description, priority, completion report, IAM role, tags) and "Review".
- **Job page:** "Status" with the progress and the failure reasons, "Overview", "Object list", "Completion report" and "Tags". The buttons are the list's. The manifest and a saved object list show as `s3://` URIs linked to the object, and the storage class of a copy by its name, as in the wizard. The "Review" step lists the job tags as key=value.
- A job is created with a confirmation, as in the console: it shows "Awaiting your confirmation to run" until "Run job".

## Emulator behaviour

- Four operations run in every release: Copy, Invoke AWS Lambda function, Replace all object tags and Delete all object tags. The emulator accepts the others and then fails the job with "This emulator does not run the ... action", so the form leaves them out. Since release 1.0.1407 it also runs `S3UpdateObjectEncryption`, which the form does not offer yet. A job made elsewhere still shows its operation and its failure reason.
- A job takes a few seconds: New, Ready, Active, then Complete or Failed. Failed tasks don't fail the job.
- A generated object list holds up to 1,000 objects. Filters on replication or encryption status fail the job, so the form offers the key filters only.
- The job's role must exist and trust `batchoperations.s3.amazonaws.com`. Otherwise the job fails about 3 seconds after it was created, before its confirmation, with 0 tasks and "Could not assume the IAM role: ..." (up to release 1.0.1341 a role that did not exist was accepted). So the pages also refresh for the first seconds of a job that waits for its confirmation. Permission policies are not checked: the new role of the form has only the trust policy, and runs every operation.
- The priority of a job that ended can't be changed.
- DescribeJob answers an unknown job with 400 "Job not found". The API turns that into a 404.
- Jobs can't be deleted.
