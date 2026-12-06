import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import nextEnv from '@next/env';

const projectDirectory = process.cwd();
process.env.NODE_ENV = 'production';
const { loadEnvConfig } = nextEnv;
loadEnvConfig(projectDirectory, false);

const require = createRequire(import.meta.url);
const instrumentationPath = resolve(projectDirectory, '.next/server/instrumentation.js');
require(instrumentationPath).register();
await import(pathToFileURL(resolve(projectDirectory, '.next/standalone/server.js')).href);
