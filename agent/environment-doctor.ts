import { execSync } from 'child_process';
import * as fs from 'fs';

function check(name: string, fn: () => void) {
  try {
    fn();
    console.log(`✅ ${name}`);
  } catch (error: any) {
    console.log(`❌ ${name}`);
    console.log(`   ${error.message}`);
  }
}

check('Node.js', () => {
  console.log(execSync('node -v').toString().trim());
});

check('npm', () => {
  console.log(execSync('npm -v').toString().trim());
});

check('TypeScript', () => {
  console.log(execSync('npx tsc -v').toString().trim());
});

check('Playwright', () => {
  console.log(execSync('npx playwright --version').toString().trim());
});

check('tsconfig.json', () => {
  if (!fs.existsSync('tsconfig.json'))
    throw new Error('Missing tsconfig.json');
});

check('package.json', () => {
  if (!fs.existsSync('package.json'))
    throw new Error('Missing package.json');
});

check('agent folder', () => {
  if (!fs.existsSync('agent'))
    throw new Error('Missing agent folder');
});