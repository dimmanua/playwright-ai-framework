import fs from 'fs';
import path from 'path';
import OpenAI from 'openai';

// Підключення до локального Ollama через OpenAI-сумісний API
const ollama = new OpenAI({
  baseURL: 'http://localhost:11434/v1',
  apiKey: 'ollama',
});

const MODEL = 'qwen3.6:35b-a3b-coding-mtp-q4_K_M';

interface Args {
  taskFile: string;
  contextFiles: string[];
  summaryOut?: string;
}

function parseArgs(): Args {
  const args = process.argv.slice(2);
  let taskFile = '';
  const contextFiles: string[] = [];
  let summaryOut: string | undefined;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--task' && args[i + 1]) {
      taskFile = args[++i];
    } else if (args[i] === '--context' && args[i + 1]) {
      contextFiles.push(...args[++i].split(',').map((s) => s.trim()).filter(Boolean));
    } else if (args[i] === '--summary' && args[i + 1]) {
      summaryOut = args[++i];
    }
  }

  if (!taskFile) {
    console.error('❌ Usage: npx.cmd ts-node agent/ask-qwen.ts --task <path> [--context file1,file2] [--summary out.md]');
    process.exit(1);
  }

  return { taskFile, contextFiles, summaryOut };
}

function readIfExists(filePath: string): string {
  const fullPath = path.resolve(process.cwd(), filePath);
  if (!fs.existsSync(fullPath)) {
    console.warn(`⚠️ Warning: File not found: ${filePath}`);
    return '';
  }
  return fs.readFileSync(fullPath, 'utf-8');
}

function applyFileBlocks(responseText: string): string[] {
  // Формат виводу:
  // ===FILE: relative/path/to/file.ts===
  // ...код...
  // ===END_FILE===
  const regex = /===FILE:\s*([^\r\n=]+)===\r?\n([\s\S]*?)===END_FILE===/g;
  const writtenFiles: string[] = [];
  let match: RegExpExecArray | null;

  while ((match = regex.exec(responseText)) !== null) {
    const relPath = match[1].trim().replace(/\\/g, '/');
    let content = match[2];

    // Прибираємо випадкові markdown-обгортки ```ts ... ``` всередині блоку
    content = content.replace(/^```[a-zA-Z0-9_-]*\r?\n/, '').replace(/\r?\n```\s*$/, '');

    // Захист від виходу за межі проєкту
    const absPath = path.resolve(process.cwd(), relPath);
    if (!absPath.startsWith(process.cwd())) {
      console.error(`⛔ Blocked unsafe path: ${relPath}`);
      continue;
    }

    fs.mkdirSync(path.dirname(absPath), { recursive: true });
    fs.writeFileSync(absPath, content, 'utf-8');
    writtenFiles.push(relPath);
    console.log(`💾 Written: ${relPath}`);
  }

  return writtenFiles;
}

async function main() {
  const { taskFile, contextFiles, summaryOut } = parseArgs();

  console.log(`\n🟢 [QWEN-35B | PLAYWRIGHT ENGINEER] Starting task: ${taskFile}`);
  console.log(`🔌 Model: ${MODEL} (Ollama local)\n`);

  const envRules = readIfExists('prompts/environment-rules.prompt.md');
  const engineerRules = readIfExists('prompts/playwright-engineer.prompt.md');
  const taskContent = readIfExists(taskFile);

  if (!taskContent) {
    console.error(`❌ Task file is empty or missing: ${taskFile}`);
    process.exit(1);
  }

  const contextBlock = contextFiles
    .map((f) => {
      const data = readIfExists(f);
      return data ? `### CONTEXT FILE: ${f}\n\`\`\`\n${data}\n\`\`\`` : '';
    })
    .filter(Boolean)
    .join('\n\n');

  const systemPrompt = `${envRules}\n\n${engineerRules}\n\n## STRICT OUTPUT PROTOCOL (MANDATORY)
You are running in automated headless mode. Do NOT ask questions.
Whenever you create or modify ANY file (TypeScript tests, fixtures, page objects, or markdown summaries), output its COMPLETE content using this exact delimiter format:

===FILE: path/to/file.ts===
// full file content here
===END_FILE===

Rules:
1. Always output the FULL file content (never partial snippets or "// ... rest of file").
2. Use forward slashes in paths (e.g., tests/fixtures/forms-fixture.ts).
3. Follow Windows PowerShell rules: NEVER use bare 'npm' or 'npx' anywhere; only 'npm.cmd', 'npx.cmd', or 'node'.
4. Start your response with: 🟢 [QWEN-35B | PLAYWRIGHT ENGINEER] → Task: ${taskFile}`;

  const userPrompt = `## TASK TO EXECUTE (${taskFile})
${taskContent}

${contextBlock ? `## REFERENCE CONTEXT FILES\n${contextBlock}` : ''}

Execute the task completely now and output all created/updated files using ===FILE: ...=== blocks.`;

  try {
    const startTime = Date.now();
    const completion = await ollama.chat.completions.create({
      model: MODEL,
      temperature: 0.15,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    });

    const elapsedSec = ((Date.now() - startTime) / 1000).toFixed(1);
    const reply = completion.choices[0]?.message?.content || '';

    console.log(`⏱️ Qwen finished in ${elapsedSec}s. Parsing file blocks...`);
    const written = applyFileBlocks(reply);

    if (written.length === 0) {
      console.warn('⚠️ Qwen returned no ===FILE: ...=== blocks. Raw output saved for inspection.');
      const fallbackPath = summaryOut || `${taskFile}.qwen-raw.md`;
      fs.mkdirSync(path.dirname(path.resolve(process.cwd(), fallbackPath)), { recursive: true });
      fs.writeFileSync(fallbackPath, reply, 'utf-8');
    } else if (summaryOut) {
      const summaryBody = [
        `# Qwen Execution Report`,
        `- **Task:** \`${taskFile}\``,
        `- **Model:** \`${MODEL}\``,
        `- **Duration:** ${elapsedSec}s`,
        `- **Files Written:**`,
        ...written.map((f) => `  - \`${f}\``),
      ].join('\n');
      fs.mkdirSync(path.dirname(path.resolve(process.cwd(), summaryOut)), { recursive: true });
      fs.writeFileSync(summaryOut, summaryBody, 'utf-8');
      console.log(`📄 Summary saved: ${summaryOut}`);
    }

    console.log(`\n✅ [QWEN-35B] Completed (${written.length} files written).\n`);
  } catch (err: any) {
    console.error('❌ Failed to communicate with Ollama. Ensure Ollama is running on localhost:11434.');
    console.error(err?.message || err);
    process.exit(1);
  }
}

main();