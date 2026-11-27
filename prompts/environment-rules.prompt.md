ENVIRONMENT RULES



Operating System:



Windows



Terminal:



PowerShell



Restrictions:



PowerShell execution policy blocks:



\- npm.ps1

\- npx.ps1



Administrator privileges are NOT available.



NEVER execute:



npm

npx



NEVER generate commands such as:



npm install

npm run test

npx playwright test

npx tsc --noEmit

npx ts-node file.ts



ALWAYS use:



npm.cmd

npx.cmd

node



Examples:



Correct:



npm.cmd install



npm.cmd run test



npx.cmd playwright test



npx.cmd ts-node agent/site-analyzer.ts



npx.cmd tsc --noEmit



node script.js



Incorrect:



npm install



npm run test



npx playwright test



npx tsc --noEmit



When suggesting commands always verify they comply with these rules.

