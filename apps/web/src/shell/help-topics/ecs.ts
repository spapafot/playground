import type { ServiceHelp } from '../topic-help';

export const help: ServiceHelp = {
  documentationUrl: 'https://docs.aws.amazon.com/AmazonECS/latest/developerguide/Welcome.html',
  topics: {
    Clusters: `
      A cluster groups services and tasks, and the capacity they run on. Use separate clusters for
      test and production.
    `,
    Cluster: `
      The cluster in which the tasks run. It has to have capacity that fits the launch type.
    `,
    'Create cluster': `
      Choose a name and the capacity: AWS Fargate, instances that Amazon ECS manages, or your own
      EC2 instances. A cluster costs nothing by itself.
    `,
    'Update cluster': `
      Change the capacity, the monitoring and the default namespace of the cluster. Running tasks
      are not affected until they are replaced.
    `,
    'Default namespace': `
      Services in this cluster use this Cloud Map namespace for Service Connect, unless they name
      another one.
    `,
    Infrastructure: `
      AWS Fargate runs tasks without servers of your own. Managed Instances are EC2 instances that
      Amazon ECS looks after. With an Auto Scaling group you look after the instances yourself.
    `,
    'Capacity providers': `
      A capacity provider supplies the infrastructure for tasks: Fargate, Fargate Spot, managed
      instances or an Auto Scaling group. A strategy spreads tasks over several of them.
    `,
    'Compute options': `
      A capacity provider strategy spreads tasks over capacity providers with a base and weights. A
      launch type simply names Fargate or EC2.
    `,
    'Launch type': `
      Fargate runs the tasks without servers of your own. EC2 runs them on the container instances
      of the cluster. External uses servers outside of AWS that you registered.
    `,
    'Container Insights': `
      Collects metrics and logs of the cluster, its services and tasks in CloudWatch. Enhanced
      observability adds metrics of each task and container. It costs extra.
    `,
    'ECS Exec encryption and logging': `
      ECS Exec opens a shell in a running container. Here you choose the key that encrypts the
      session and where its commands and output are logged.
    `,
    'KMS Key ID for ECS Exec session': `
      The AWS KMS key that encrypts an ECS Exec session between your computer and the container. The
      role of the task needs permission to use the key.
    `,
    'Managed storage': `
      The AWS KMS key for the storage that Amazon ECS manages for the tasks of this cluster. Without
      a choice, AWS uses a key of its own.
    `,
    'Fargate ephemeral storage': `
      The AWS KMS key for the disk space that Fargate gives to the tasks of this cluster. Without a
      choice, AWS uses a key of its own.
    `,
    Account: `
      Account settings turn features of Amazon ECS on or off. They belong to the IAM user or role
      that is named here. The account can also have default settings, which apply to everyone without
      settings of their own.
    `,
    'AWSVPC Trunking': `
      In the awsvpc network mode each task needs a network interface, and an instance has only a
      few. With trunking, supported instance types get more, so that more tasks fit on an instance.
      It applies to container instances that are launched after you turned it on.
    `,
    'CloudWatch Container Insights observability': `
      Decides whether new clusters collect metrics and logs with Container Insights. Clusters that
      exist keep their own setting. It costs extra.
    `,
    'Resource Tagging Authorization': `
      With this setting, creating a resource with tags also needs the permission ecs:TagResource.
      Without it, the permission to create the resource is enough.
    `,
    'Default log driver mode': `
      What a container does when its logs cannot be delivered fast enough. With blocking it waits,
      which can stop the application. With non-blocking the logs go through a buffer, and messages
      are lost when it is full. It applies to containers without a mode of their own.
    `,
    'Task definitions': `
      A task definition is the plan for a task: its containers, their images, CPU, memory, ports,
      volumes and roles. Each change creates a new revision.
    `,
    'Task definition': `
      The plan that the tasks follow. Choose a family and one of its revisions.
    `,
    'Task definition family': `
      The name that all revisions of a task definition share. It can have letters, numbers, hyphens
      and underscores.
    `,
    'Task definition revision': `
      The number of the version. A revision never changes. To change something, create a new
      revision and update the service.
    `,
    'Task definition JSON': `
      The whole task definition as JSON. Use it for settings that the form does not show, or to keep
      the definition with your code.
    `,
    'Infrastructure requirements': `
      What the task needs: the launch type, the operating system, the size, the network mode and the
      roles.
    `,
    'Operating system': `
      The operating system and the processor of the task. The images of the containers have to be
      built for them. ARM64 usually costs less.
    `,
    'Network mode': `
      awsvpc gives each task its own network interface and security groups, and is the only mode on
      Fargate. bridge and host use the network of the container instance.
    `,
    'Task size': `
      The CPU and the memory that all containers of the task share. Fargate needs both, in certain
      combinations.
    `,
    'Task role': `
      The IAM role that the code in the containers uses to call AWS services.
    `,
    'Task execution role': `
      The IAM role that Amazon ECS itself uses to start the task: to pull images, to write logs and
      to read secrets.
    `,
    Container: `
      Name, image and settings of one container. When an essential container stops, the whole task
      stops.
    `,
    'Private registry': `
      Credentials for a registry other than Amazon ECR that needs a login. They are stored in
      Secrets Manager.
    `,
    'Port mappings': `
      The ports on which the container listens. The name of a port is used by Service Connect.
    `,
    'Read only root file system': `
      The container cannot write to its own file system, only to volumes. That makes an attack
      harder.
    `,
    'Resource allocation limits': `
      The CPU and the memory of this container. It is stopped when it uses more memory than its hard
      limit. The soft limit is the memory that is reserved for it.
    `,
    'Environment variables': `
      Values that the container gets when it starts. ValueFrom reads a value from Secrets Manager or
      Parameter Store. Use that for passwords.
    `,
    'Environment files': `
      Files with environment variables in a bucket. A variable that is set in the container itself
      wins.
    `,
    'Log collection': `
      Sends the output of the container to CloudWatch Logs, or with FireLens to other destinations.
      The task execution role needs permission to write there.
    `,
    'Restart policy': `
      Lets Amazon ECS restart this container when it exits, without a new task. You can name exit
      codes that do not cause a restart.
    `,
    HealthCheck: `
      A command that Amazon ECS runs in the container again and again. After several failures the
      container is unhealthy, and a service replaces the task.
    `,
    'Start timeout': `
      How long a container waits for the containers that it depends on.
    `,
    'Stop timeout': `
      How long the container gets to stop by itself before it is killed. On Fargate the maximum is
      120 seconds.
    `,
    'Docker configuration': `
      The entry point, the command, the working directory and the user of the container. They
      replace those of the image.
    `,
    'Docker labels': `
      Names and values that are added to the container, like the labels of docker run. Some tools
      read their configuration from them.
    `,
    Ulimits: `
      Limits of the operating system for the container, such as the number of open files (nofile).
    `,
    'Ephemeral storage': `
      The disk space of a Fargate task: 20 GiB, or more if you ask for it, up to 200 GiB. Everything
      on it is gone when the task stops.
    `,
    Volumes: `
      Storage that containers of the task share, or that stays after the task: bind mounts, Amazon
      EFS, Amazon EBS, FSx for Windows File Server or Docker volumes.
    `,
    Volume: `
      Settings of the Amazon EBS volume that each task gets when it starts, such as its size and
      type.
    `,
    'Mount points': `
      Where a volume shows up in the container. Read only keeps the container from changing it.
    `,
    'Volumes from': `
      Mounts all volumes of another container of the task.
    `,
    Services: `
      A service keeps a number of tasks running, replaces those that fail and connects them with a
      load balancer.
    `,
    Service: `
      The task definition, the number of tasks and the way that the service replaces them.
    `,
    'Service details': `
      Name the service and choose the task definition. The name cannot be changed later.
    `,
    'Create service': `
      A service keeps a number of tasks running and replaces those that fail. Use it for
      applications that run all the time. For work that ends, run a task.
    `,
    'Update service': `
      Changes start a new deployment: new tasks replace the old ones, step by step. Force new
      deployment does the same without a change, for example to pull a new image with the same tag.
    `,
    Environment: `
      The cluster and the capacity on which the tasks run.
    `,
    'Deployment configuration': `
      Replica runs a number of tasks. Daemon runs one task on each container instance. The minimum
      and maximum percentages decide how many tasks may run during a deployment.
    `,
    Deployments: `
      Each change of the service starts a deployment. The circuit breaker can stop one whose tasks
      do not start, and go back to the last one that worked.
    `,
    Events: `
      Messages of the service, newest first, for example that it started tasks, or why it cannot
      place one.
    `,
    'Event history': `
      Changes of the state of tasks and services that Amazon ECS sent to EventBridge, for example
      why a task stopped.
    `,
    Networking: `
      The subnets and the security groups of the tasks. A task in a public subnet needs a public IP
      address to pull its image, unless there are endpoints. In a private subnet it needs a NAT
      gateway or endpoints.
    `,
    'Load balancing': `
      The load balancer spreads the requests over the tasks of the service, and leaves out those
      that fail the health check. Amazon ECS registers the tasks with the target group.
    `,
    'Service auto scaling': `
      Changes the number of tasks with the load, between a minimum and a maximum. Target tracking
      keeps a metric, such as the CPU use, near a value.
    `,
    'Service Connect': `
      Lets services of a namespace reach each other with short names. A small proxy next to each
      task balances the requests and adds metrics.
    `,
    'Service discovery': `
      Registers the tasks in a DNS namespace of AWS Cloud Map, so that other applications find them
      by name. AWS recommends Service Connect for traffic between services.
    `,
    Namespace: `
      The Cloud Map namespace in which the services find each other by name.
    `,
    'DNS namespace': `
      The private DNS namespace in which Cloud Map creates the records of the service.
    `,
    Tasks: `
      A task is a running copy of a task definition. A task that was stopped stays in the list for
      about an hour.
    `,
    Task: `
      The containers, the network and the state of this task. A stopped task shows the reason.
    `,
    'Run task': `
      Starts tasks that run until their work is done. Nothing replaces them when they fail. For
      applications that run all the time, create a service.
    `,
    'Task overrides': `
      Change the roles, the size, the command or the variables for this run only. The task
      definition stays as it is.
    `,
    Logs: `
      The output of the containers, from the log group that the task definition names. Without a log
      configuration there is nothing to show.
    `,
    'Scheduled tasks': `
      Runs tasks at fixed times or intervals, with an EventBridge rule. Use it for work such as a
      nightly report.
    `,
    Schedule: `
      A fixed interval, or a cron expression in UTC. An expression has six fields: minutes, hours,
      day of month, month, day of week and year.
    `,
    Target: `
      The task that the rule starts: its task definition, the number of tasks and the network.
      EventBridge needs an IAM role that may run it.
    `,
    'Create scheduled task': `
      Runs tasks at fixed times or intervals, with an EventBridge rule. Use it for work such as a
      nightly report.
    `,
    'Edit scheduled task': `
      Change when the rule runs and which task it starts. The change applies from the next run.
    `,
  },
};
