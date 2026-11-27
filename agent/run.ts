
import { execSync } from 'child_process';

const url = process.argv[2];

if (!url) {
  throw new Error('URL required');
}

console.log('STEP 1 Analyze');

execSync(
  `npx ts-node agent/site-analyzer.ts ${url}`,
  { stdio: 'inherit' }
);

console.log('STEP 2 Selectors');

execSync(
  `npx ts-node agent/selector-analyzer.ts ${url}`,
  { stdio: 'inherit' }
);

console.log('STEP 3 Generate Test');

execSync(
  `npx ts-node agent/test-generator.ts`,
  { stdio: 'inherit' }
);

console.log('✅ AGENT FINISHED');