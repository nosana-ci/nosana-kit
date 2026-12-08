FROM debian:bookworm-slim

ARG AGAVE_VERSION=v4.4.2
RUN apt-get update \
  && apt-get install -y --no-install-recommends bzip2 ca-certificates curl \
  && curl -sSfL "https://github.com/anza-xyz/agave/releases/download/${AGAVE_VERSION}/solana-release-x86_64-unknown-linux-gnu.tar.bz2" \
    | tar -xj -C /tmp solana-release/bin/solana solana-release/bin/solana-test-validator \
  && mv /tmp/solana-release/bin/solana /tmp/solana-release/bin/solana-test-validator /usr/local/bin/ \
  && rm -rf /tmp/solana-release /var/lib/apt/lists/*

COPY docker/prefetch.sh /usr/local/bin/prefetch.sh
COPY docker/validator-entrypoint.sh /usr/local/bin/validator-entrypoint.sh
COPY keys/ /data/keys/
COPY fixtures/ /data/fixtures/

RUN chmod +x /usr/local/bin/prefetch.sh /usr/local/bin/validator-entrypoint.sh

# Pre-fetch Nosana programs and accounts from devnet during build
# so the validator starts instantly without network access at runtime.
ARG SOURCE_CLUSTER_URL=https://api.devnet.solana.com
RUN SOURCE_CLUSTER_URL=${SOURCE_CLUSTER_URL} /usr/local/bin/prefetch.sh

EXPOSE 8899 8900 8001

HEALTHCHECK --interval=2s --timeout=5s --retries=20 \
  CMD solana cluster-version --url http://127.0.0.1:8899

ENTRYPOINT ["/bin/bash", "/usr/local/bin/validator-entrypoint.sh"]
