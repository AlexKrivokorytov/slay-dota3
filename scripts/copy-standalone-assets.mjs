import { cp, mkdir } from 'node:fs/promises';

const standaloneDirectory = '.next/standalone';

await mkdir(`${standaloneDirectory}/.next`, { recursive: true });
await cp('.next/static', `${standaloneDirectory}/.next/static`, { recursive: true, force: true });
await cp('public', `${standaloneDirectory}/public`, { recursive: true, force: true });
