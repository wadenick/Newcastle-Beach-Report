import fs from 'node:fs/promises';
import path from 'node:path';
import { buildReport } from './report.mjs';

const output = path.resolve('site/data/beaches.json');

async function run() {
  let previous;
  try {
    previous = JSON.parse(await fs.readFile(output, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const payload = await buildReport(previous);
  await fs.mkdir(path.dirname(output), { recursive: true });
  await fs.writeFile(output, JSON.stringify(payload, null, 2));
  console.log(`Wrote ${output}`);
}

run().catch(error => {
  console.error(error);
  process.exit(1);
});
