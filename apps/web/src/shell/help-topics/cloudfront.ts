import type { ServiceHelp } from '../topic-help';

export const help: ServiceHelp = {
  documentationUrl:
    'https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/Introduction.html',
  topics: {
    Distributions: `
      A distribution takes requests at an address of its own, gets the content from your origins
      and keeps it in a cache.

      In the emulator, the address is 127.0.0.1 with a port. Each distribution takes one port of the
      range that the emulator has for its listeners, which load balancers and APIs use too. Delete
      distributions that you don't need, so that the ports don't run out.
    `,
    'Distribution domain name': `
      The address of the distribution, for both HTTP and HTTPS. On AWS it is a name that ends in
      cloudfront.net.

      Copy it and paste it into the address bar of your browser. The emulator answers 403 to a
      request that starts on another page, so a link on this page wouldn't work.

      The address answers a few moments after the distribution was created. For HTTPS, a browser
      warns about the certificate, because it comes from the emulator.
    `,
    'Distribution options': `
      The name is stored as the tag Name, so you can change it later under Tags. The description is
      a setting of the distribution.
    `,
    'Domains and certificate': `
      Alternate domain names are your own names for the distribution, such as www.example.com. A
      certificate that covers them is needed too.
    `,
    'Edit settings': `
      The settings that are for the whole distribution. Origins, behaviors and error pages have tabs
      of their own.
    `,
    'Alternate domain name (CNAME)': `
      Your own names for the distribution, such as www.example.com or *.example.com. The certificate
      has to cover each of them.

      A name doesn't lead to the distribution by itself, also not with a record in Route 53, because
      your system can't resolve the names of the emulator. To try one, send it as the host of a
      request to the address of the distribution.
    `,
    'Custom SSL certificate': `
      The certificate for the alternate domain names. It has to be issued. A certificate that you
      import into ACM can be used at once.

      Without one, the distribution uses the certificate of CloudFront, which covers only its own
      address.
    `,
    'Security policy': `
      The oldest version of TLS and the ciphers that viewers can use for HTTPS.
    `,
    'Supported HTTP versions': `
      The versions that viewers can use besides HTTP/1.0 and HTTP/1.1.

      The emulator keeps the setting, but it always answers with HTTP/1.1.
    `,
    'Price class': `
      The Regions whose edge locations serve your content, which decides about the price.

      The emulator keeps the setting, but it has no effect: there is one edge location, on this
      machine, and it costs nothing.
    `,
    IPv6: `
      Whether viewers can reach the distribution over IPv6 too.

      The emulator keeps the setting, but it has no effect: a distribution answers only at
      127.0.0.1, an IPv4 address.
    `,
    Origins: `
      An origin is where the distribution gets your content from. Behaviors decide which requests go
      to which origin.

      An origin can be deleted once no behavior and no origin group uses it.
    `,
    'Origin domain': `
      Where the content comes from. These origins work in the emulator: a bucket, the website of a
      bucket, a load balancer, an HTTP or REST API of API Gateway, and the URL of a Lambda function.

      For every other domain the distribution answers 502, because the emulator sends no requests to
      the internet or to a server on this machine.

      The stage of a REST API belongs into the origin path, for example /prod.
    `,
    Protocol: `
      How CloudFront connects to the origin. Match viewer uses the protocol of the request.

      The website of a bucket answers only HTTP. An API and the URL of a function need HTTPS.
      A load balancer answers the protocol of its listener.
    `,
    'Origin access': `
      Whether CloudFront signs its requests to the origin. With an origin access control, a bucket
      can stay private: its policy lets only this distribution read the objects.

      When the policy of the bucket has no such statement, the Origins tab offers it, to copy or to
      add.

      On AWS, a function URL needs a permission for CloudFront too. The emulator answers signed
      requests without it.
    `,
    'Origin Shield': `
      One more cache between the edge locations and the origin, in the Region that you choose.

      The emulator keeps the setting, but it has no effect.
    `,
    'Connection attempts and timeout': `
      How often CloudFront tries to connect to the origin, and how long it waits each time. After
      that the viewer gets an error, or an origin group sends the request to its secondary origin.

      The emulator keeps both settings, but they have no effect: it knows at once whether an origin
      can be reached.
    `,
    'Response timeout': `
      How long CloudFront waits for the origin to answer, and to send the next part of an answer.

      The emulator counts the time of the whole answer. The viewer gets 504 when it takes longer.
    `,
    'Keep-alive timeout': `
      How long an idle connection to the origin stays open for the next request.

      The emulator keeps the setting, but it has no effect: it opens no connections to its origins.
    `,
    'Response completion timeout': `
      The longest time for the whole answer of the origin. It can't be shorter than the response
      timeout.

      The emulator keeps the setting, but it has no effect, because its response timeout already
      counts for the whole answer.
    `,
    'Origin IP address type and HTTP version': `
      Which kind of addresses and which version of HTTP CloudFront uses for connections to the
      origin.

      The emulator keeps both settings, but they have no effect on its origins.
    `,
    'Origin groups': `
      A primary and a secondary origin for the same content. When the primary origin fails with one
      of the chosen status codes, CloudFront sends the request to the secondary one.

      In the emulator, an origin that can't be reached counts as 502 or 504, so choose these codes
      too.

      Choose the group as the origin of a behavior. On AWS, such a behavior can allow only GET, HEAD
      and OPTIONS. The emulator doesn't check that.
    `,
    'Allow private access to CloudFront': `
      Playground creates an origin access control with the distribution. For a bucket it also adds a
      statement to the bucket policy that lets only this distribution read the objects. The other
      statements stay.
    `,
    'Default settings of an origin type': `
      Every type: HTTP is redirected to HTTPS, 3 connection attempts, a connection timeout of 10
      seconds and a response timeout of 30 seconds.

      Amazon S3: GET and HEAD, with the cache policy CachingOptimized.

      The other types: all methods, with the cache policy CachingDisabled and the origin request
      policy AllViewerExceptHostHeader. Nothing is cached until you choose another cache policy.
    `,
    Behaviors: `
      A behavior says what happens with the requests for a path pattern: which origin gets them, who
      can send them and how long the answer is cached.

      CloudFront uses the first behavior whose pattern matches, in the order of this list. The
      default behavior is always the last one. Move a behavior up or down, and then choose Save.
    `,
    'Path pattern': `
      The requests that the behavior is for, such as /images/*.jpg or /api/*. The asterisk stands for
      any characters, the question mark for one. Upper and lower case count.

      The default behavior takes every request that no other pattern matches.
    `,
    'Compress objects automatically': `
      CloudFront compresses files such as text, CSS and JavaScript when the viewer accepts it. The
      cache policy has to allow it too.
    `,
    'Smooth streaming': `
      For media files in the format of Microsoft Smooth Streaming.

      The emulator keeps the setting, but it has no effect: a request for such a file gets the same
      answer with and without it.
    `,
    'Viewer protocol policy': `
      Whether viewers can use HTTP. The redirect answers a request over HTTP with 301 and the same
      address with https.
    `,
    'Cache key and origin requests': `
      The cache policy says which headers, cookies and query strings make a difference for the cache,
      and how long an object stays. The origin request policy says what else the origin gets.

      Legacy cache settings do both in the behavior itself. Use one of the policies when you can.
    `,
    'Object caching': `
      Use origin cache headers lets the Cache-Control header of the origin decide, with one day for
      an object without it. Customize sets the limits for that yourself.
    `,
    'Error pages': `
      What viewers get when the origin answers with an error: a page of your own, and another status
      code if you want.
    `,
    'Error response': `
      The minimum TTL says how long CloudFront keeps the error before it asks the origin again.

      The page is an object that the distribution can serve itself, so a behavior has to lead to it.
      For a single page application, answer 403 and 404 with /index.html and the code 200.
    `,
    Invalidations: `
      An invalidation removes objects from the cache before they expire. The next request for them
      goes to the origin again.
    `,
    'Object paths to invalidate': `
      The paths as viewers request them, each one starting with a slash. /images/* removes
      everything below /images/, and /* removes the whole cache.
    `,
    'Origin access controls': `
      An origin access control says how CloudFront signs its requests to a bucket or a function, so
      that only your distribution can read them. One control can be used by many origins.

      A control that an origin uses can't be deleted.
    `,
    'Managed policies': `
      Policies that AWS made for common cases. Every distribution can use them, and nobody can
      change or delete them.
    `,
    'Custom policies': `
      Your own policies. A change works at once for every distribution that uses the policy. A
      policy that a distribution uses can't be deleted.
    `,
    'TTL settings': `
      How long an object stays in the cache, in seconds. The Cache-Control header of the origin
      decides, within the minimum and the maximum. The default is for an object without such a
      header.

      A minimum, maximum and default of 0 turn the cache off.
    `,
    'Cache key settings': `
      What makes two requests different for the cache, besides the path. Include only what changes
      the answer of the origin: every other value brings one more copy into the cache.

      The origin gets everything that is in the cache key.

      AWS also takes an asterisk in the name of a cookie for any text. The emulator compares the
      whole name.
    `,
    'Compression support': `
      Whether the cache keeps compressed copies for viewers that accept them. The behavior has to
      compress objects automatically too, and the maximum TTL has to be greater than 0.
    `,
    'Origin request settings': `
      What the origin gets besides the values of the cache key. These values don't change what is
      kept in the cache.

      CloudFront can add headers of its own, such as CloudFront-Viewer-Country. The emulator sends
      the ones about the country, the address and the protocol of the viewer. The country is US,
      unless the viewer sends another one in this header.
    `,
    'Cross-origin resource sharing (CORS)': `
      Lets pages of other sites read the answers. The headers go only to requests that have an
      Origin header.

      On AWS, an origin can have an asterisk, such as https://*.example.com. The emulator compares
      the whole origin, so such an entry lets nobody in.
    `,
    'Security headers': `
      Headers that tell the browser of the viewer to be careful, for example to use only HTTPS or
      not to show the page in a frame.

      With origin override, the value of the policy replaces the one that the origin sends. Without
      it, the header is added only when the origin sends none.
    `,
    'Custom headers': `
      Your own headers for every answer. With origin override, the value replaces the one that the
      origin sends.
    `,
    'Remove headers': `
      Headers of the origin that viewers don't get, such as X-Powered-By. When the policy also
      adds a header with the same name, viewers get that one.
    `,
    'Server-Timing header': `
      Tells how CloudFront handled the request, for example whether the answer came from the cache.
      The sampling rate is the percentage of the answers that get the header.
    `,
    'Web Application Firewall (WAF)': `
      AWS WAF checks each request before CloudFront looks into its cache. What it blocks gets the
      answer 403 and never reaches the origin. The rules are in a protection pack, which is also
      called a web ACL.

      A new WAF configuration has three rule groups that AWS manages: the Amazon IP reputation list,
      the core rule set and the known bad inputs. You find it in AWS WAF under the name
      CreatedByCloudFront and can change its rules there. The core rule set also blocks requests
      without a user agent. The IP reputation list blocks nothing in the emulator, which has no such
      list.
    `,
    'Security - Web Application Firewall (WAF)': `
      Which protections the rules of the protection pack (web ACL) give the distribution. Monitor mode
      means that the rules only count the requests that they match.

      Core protections are the rule groups that a new WAF configuration has. Rules inside of rule
      groups of your own are not looked at here: open the web ACL in AWS WAF to see them all.

      A web ACL that you take off the distribution stays in AWS WAF.
    `,
    'Restrict viewer access': `
      Answers only viewers whose URL or cookies are signed with the private key of one of your key
      groups. Everybody else gets the answer 403.

      Your application makes the signature, with the private key and the ID of its public key. An
      SDK has a function for it. The emulator checks the signatures of RSA keys. It refuses every
      signature of an ECDSA key.
    `,
    'Public keys': `
      CloudFront checks signed URLs and signed cookies with a public key. The private key stays with
      you: your application signs with it.

      A key has an effect once it is in a key group that a behavior trusts. Its name and its value
      can't be changed. To replace a key, add a new one to the group and then remove the old one.
    `,
    'CloudFront geographic restrictions': `
      Lets only viewers of some countries in, or keeps those of some countries out. The others get the
      answer 403. The restriction covers the whole distribution.

      The emulator counts every request from this computer as one from the United States. To try
      another country, send the header CloudFront-Viewer-Country with its code, for example GR. On
      AWS, viewers cannot choose their country that way.
    `,
    'Access log destinations': `
      Writes a record of every request that the distribution answers. CloudWatch Logs delivers the
      records to a bucket, as compressed files. The emulator writes a file for each request, a few
      seconds later.

      A distribution can have several destinations, each with its own fields and format. Destinations
      in CloudWatch Logs or Data Firehose that were made elsewhere are listed too. You can delete
      them here, but not edit them.
    `,
    'Partitioning of access logs': `
      The folders below the bucket and its prefix. CloudWatch Logs puts AWSLogs, the account and
      cloudfront before them. On AWS, it leaves these out when the bucket has a prefix.

      The emulator replaces {distribution_id}, {accountid}, {region}, {yyyy}, {MM}, {dd} and {HH}. The
      documentation of AWS names {DistributionId} and {distributionid} for the ID, and the emulator
      leaves these two as they are.
    `,
    'Amazon S3 (Legacy) access logs': `
      The older way to write access logs, as a setting of the distribution itself. The files always
      have the same fields. The distribution writes them with the ACL of the bucket, so the bucket
      needs ACLs enabled. New buckets have them disabled.
    `,
    'Function associations': `
      Functions that change a request or an answer on its way. A CloudFront function runs at the
      viewer events. It has to be published. A Lambda@Edge function can run at all four events, and
      you enter the ARN of one of its versions, not of the function itself.

      The role of a Lambda@Edge function has to trust edgelambda.amazonaws.com. With "Include body",
      the function also gets the body of the request.

      The emulator runs both kinds at the viewer events. It keeps the functions of the origin events
      without running them.
    `,
    Functions: `
      Small JavaScript functions that CloudFront runs for a request or for an answer, for example to
      redirect to another address or to add a header.

      Each has a development stage, which you edit and test, and a live stage, which distributions
      run. Unpublished means that there is no live stage yet, and Deployed that a distribution uses
      the function.
    `,
    'Function runtime': `
      On AWS, version 1.0 knows only an older JavaScript, without const, let and async. The emulator
      runs newer code there too, so test such a function on AWS before you rely on it. A function with
      a KeyValueStore needs version 2.0.
    `,
    'Function code': `
      The code needs a function with the name handler. It gets the event and returns the request, or
      a response. You can edit the development stage only. Publish it to change the live stage.

      Saving doesn't check the code. Run a test to see its errors. The code can have up to 10 KB.
    `,
    'Associated KeyValueStore': `
      A store of keys and values that the function can read. The emulator doesn't let Playground read
      or change the values, so this page only names the store. It stays with the function when you
      save, and publishing copies it to the live stage.
    `,
    'Test configuration': `
      Runs the function once with an event that you describe, without a distribution. The names of
      headers are in lower case in the event, as CloudFront passes them on.

      "Edit event JSON" shows the whole event. There you can add parts that have no field, such as
      the attributes of a cookie.
    `,
    'Compute utilization': `
      The time that the function took, as a percentage of the most that CloudFront allows. Up to 50
      is well within the limit. From 71 on, CloudFront can stop the function on AWS.

      The emulator measures the time on your computer, so the number differs from that on AWS.
    `,
    'Function output': `
      What the function returned: the request that goes on to the cache and the origin, or a response
      for the viewer.
    `,
    'Publish a function': `
      Copies the code, the runtime and the KeyValueStore of the development stage to the live stage.
      Distributions that use the function run the new code at once.
    `,
  },
};
