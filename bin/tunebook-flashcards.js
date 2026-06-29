#!/usr/bin/env node
import { parseArgs } from '../src/cli.js';
import { run } from '../src/index.js';

try {
  await run(parseArgs(process.argv.slice(2)));
} catch (e) {
  console.error('Error: ' + e.message);
  process.exit(1);
}
