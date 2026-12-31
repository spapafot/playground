# Two images from one file, so that both hold the same emulator:
#   --target emulator     AWS Emulator alone (docker-compose.yml)
#   --target playground   the emulator with the Playground console (compose.playground.yml)

# "pinned" is the emulator release that Playground was tested with, "latest" AWS's newest one
ARG EMULATOR_SOURCE=pinned

FROM public.ecr.aws/amazonlinux/amazonlinux:2023-minimal AS amazonlinux

# AWS offers only its newest package for download, so the tested one comes from an earlier release
# image. Its digest never changes.
FROM spapafot/playground:1.6.0-aws1.0.1502-amd64@sha256:1ee8572b3d127f92205ff69a68d9a3ebe18a06992e22c7779e9bae777e765b46 AS pinned-amd64

# ADD asks AWS on every build whether there is a newer package. The result of a RUN with curl would
# stay in the build cache.
FROM scratch AS download-amd64
ADD https://downloads.aws.com/aws-emulator/packages/aws-emulator/LTS/latest/aws-emulator-x86_64.rpm /aws-emulator.rpm
FROM scratch AS download-arm64
ADD https://downloads.aws.com/aws-emulator/packages/aws-emulator/LTS/latest/aws-emulator-aarch64.rpm /aws-emulator.rpm
FROM download-${TARGETARCH} AS download

FROM amazonlinux AS latest
COPY --from=download /aws-emulator.rpm /tmp/aws-emulator.rpm
RUN rpm -i /tmp/aws-emulator.rpm \
    && rpm -q aws-emulator > /etc/playground-emulator-version

FROM latest AS latest-amd64
FROM latest AS latest-arm64
# No image holds the tested release for ARM64 yet
FROM latest AS pinned-arm64

FROM ${EMULATOR_SOURCE}-${TARGETARCH} AS emulator-package

# The shared directory is created up front so a mounted volume is writable by the emulator user
FROM amazonlinux AS emulator-base
COPY --from=emulator-package /opt/aws-emulator /opt/aws-emulator
COPY --from=emulator-package /etc/playground-emulator-version /etc/playground-emulator-version
RUN ln -s /opt/aws-emulator/bin/aws-emulator /usr/bin/aws-emulator \
    && mkdir -p /home/emulator/.aws/emulator \
    && chown -R 1000:1000 /home/emulator
ENV HOME=/home/emulator

# As in the AWS Emulator user guide (AWS publishes no prebuilt image):
# https://docs.aws.amazon.com/emulator/latest/userguide/getting-started-docker.html
FROM emulator-base AS emulator
USER 1000
EXPOSE 9297
ENTRYPOINT ["aws-emulator", "-b", "0.0.0.0"]

FROM node:24-bookworm-slim AS console-build
WORKDIR /build

COPY package.json package-lock.json ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json
RUN npm ci

COPY apps ./apps
COPY scripts/package ./scripts/package
COPY LICENSE ./LICENSE
RUN npm run package
WORKDIR /build/release/package
RUN npm install --omit=dev --ignore-scripts --package-lock=false

# The upstream package includes the engine; Playground does not reimplement AWS services.
FROM emulator-base AS playground
LABEL org.opencontainers.image.title="Playground" \
      org.opencontainers.image.description="AWS Emulator and the Playground console for local development" \
      org.opencontainers.image.source="https://github.com/spapafot/playground"

RUN dnf install -y libstdc++ && dnf clean all

COPY --from=console-build /usr/local/bin/node /usr/local/bin/node
COPY --from=console-build /usr/local/LICENSE /usr/share/licenses/node/LICENSE
COPY --from=console-build /build/release/package /opt/playground
COPY scripts/docker /opt/playground/container

USER 1000:1000
ENV API_HOST=0.0.0.0 \
    API_PORT=8787 \
    GATEWAY_PORT=4566 \
    EMULATOR_PORT=9297 \
    EMULATOR_TELEMETRY=off
EXPOSE 4566 8787
STOPSIGNAL SIGTERM
HEALTHCHECK --interval=10s --timeout=8s --start-period=60s --retries=3 \
  CMD ["node", "/opt/playground/container/health.mjs"]
ENTRYPOINT ["node", "/opt/playground/container/start.mjs"]
