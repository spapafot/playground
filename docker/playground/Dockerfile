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

FROM public.ecr.aws/amazonlinux/amazonlinux:2023-minimal
ARG TARGETARCH
LABEL org.opencontainers.image.title="Playground" \
      org.opencontainers.image.description="AWS Emulator and the Playground console for local development" \
      org.opencontainers.image.source="https://github.com/spapafot/playground"

# The upstream package includes the engine; Playground does not reimplement AWS services.
RUN case "$TARGETARCH" in \
      amd64) arch=x86_64 ;; \
      arm64) arch=aarch64 ;; \
      *) echo "Unsupported architecture: $TARGETARCH" >&2; exit 1 ;; \
    esac \
    && dnf install -y libstdc++ \
    && curl --fail --location --retry 3 \
      "https://downloads.aws.com/aws-emulator/packages/aws-emulator/LTS/latest/aws-emulator-${arch}.rpm" \
      --output /tmp/aws-emulator.rpm \
    && rpm -i /tmp/aws-emulator.rpm \
    && rpm -q aws-emulator > /etc/playground-emulator-version \
    && rm /tmp/aws-emulator.rpm \
    && dnf clean all \
    && mkdir -p /home/emulator/.aws/emulator \
    && chown -R 1000:1000 /home/emulator

COPY --from=console-build /usr/local/bin/node /usr/local/bin/node
COPY --from=console-build /usr/local/LICENSE /usr/share/licenses/node/LICENSE
COPY --from=console-build /build/release/package /opt/playground
COPY scripts/docker /opt/playground/container

USER 1000:1000
ENV HOME=/home/emulator \
    API_HOST=0.0.0.0 \
    API_PORT=8787 \
    GATEWAY_PORT=4566 \
    EMULATOR_PORT=9297 \
    EMULATOR_TELEMETRY=off
EXPOSE 4566 8787
STOPSIGNAL SIGTERM
HEALTHCHECK --interval=10s --timeout=8s --start-period=60s --retries=3 \
  CMD ["node", "/opt/playground/container/health.mjs"]
ENTRYPOINT ["node", "/opt/playground/container/start.mjs"]

