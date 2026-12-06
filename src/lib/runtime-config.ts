export function assertProductionConfiguration(nodeEnv = process.env.NODE_ENV, proxyHeader = process.env.TRUSTED_PROXY_HEADER) {
  if (nodeEnv !== 'production') return;
  if (proxyHeader?.trim().toLowerCase() !== 'cf-connecting-ip') {
    throw new Error('TRUSTED_PROXY_HEADER must be set to cf-connecting-ip in production.');
  }
}
