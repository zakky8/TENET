#!/usr/bin/env node
// Start: node tenet help
import { main } from './engine/cli.ts';

process.exitCode = await main(process.argv.slice(2));
