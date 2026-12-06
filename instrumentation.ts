import { assertProductionConfiguration } from './src/lib/runtime-config';

export function register() {
  assertProductionConfiguration();
}
