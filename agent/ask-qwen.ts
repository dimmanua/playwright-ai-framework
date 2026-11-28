import fs from 'fs';
import path from 'path';

const MODEL = 'qwen3.6:35b-a3b-coding-mtp-q4_K_M';
const OLLAMA_CONTEXT_SIZE = 32768;
const MAX_CONTEXT_CHARS = 16000;
const MAX_CONTEXT_FILE_CHARS = 7000;
const MAX_PROMPT_TOKENS = 32768;
const RESERVED_OUTPUT_TOKENS = 12000;
const MAX_INPUT_TOKENS = MAX_PROMPT_TOKENS - RESERVED_OUTPUT_TOKENS;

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

function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

function trimContextText(filePath: string, text: string): string {
  if (text.length <= MAX_CONTEXT_FILE_CHARS) return text;

  const marker = `\n\n[TRUNCATED: ${filePath} exceeds ${MAX_CONTEXT_FILE_CHARS} characters]\n`;
  const keep = Math.max(1000, MAX_CONTEXT_FILE_CHARS - marker.length);
  const headLength = Math.floor(keep * 0.75);
  const tailLength = keep - headLength;
  return `${text.slice(0, headLength)}${marker}${text.slice(-tailLength)}`;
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
    const projectRoot = path.resolve(process.cwd());
    const absPath = path.resolve(projectRoot, relPath);
    const projectRelativePath = path.relative(projectRoot, absPath);
    if (
      !projectRelativePath ||
      projectRelativePath === '..' ||
      projectRelativePath.startsWith(`..${path.sep}`) ||
      path.isAbsolute(projectRelativePath)
    ) {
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

async function readOllamaChatStream(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error('Ollama response did not include a stream body.');
  }

  const decoder = new TextDecoder();
  let buffer = '';
  let content = '';
  let finishReason = '';

  while (true) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() || '';

    for (const line of lines) {
      if (!line.trim()) continue;
      const chunk: {
        message?: { content?: string };
        done_reason?: string;
        error?: string;
      } = JSON.parse(line);
      if (chunk.error) throw new Error(chunk.error);
      content += chunk.message?.content || '';
      finishReason = chunk.done_reason || finishReason;
    }

    if (done) break;
  }

  if (buffer.trim()) {
    const chunk: {
      message?: { content?: string };
      done_reason?: string;
      error?: string;
    } = JSON.parse(buffer);
    if (chunk.error) throw new Error(chunk.error);
    content += chunk.message?.content || '';
    finishReason = chunk.done_reason || finishReason;
  }

  reader.releaseLock();
  if (finishReason === 'length') {
    throw new Error(
      'Qwen reached the configured output token limit before completing the file.'
    );
  }
  return content;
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

  let contextChars = 0;
  const contextBlocks: string[] = [];
  for (const contextFile of contextFiles) {
    const rawData = readIfExists(contextFile);
    if (!rawData) continue;

    const data = trimContextText(contextFile, rawData);
    const block = `### CONTEXT FILE: ${contextFile}\n\`\`\`\n${data}\n\`\`\``;
    if (contextChars + block.length > MAX_CONTEXT_CHARS) {
      const remaining = MAX_CONTEXT_CHARS - contextChars;
      if (remaining < 500) {
        console.warn(`⚠️ Context budget reached; skipping remaining file: ${contextFile}`);
        break;
      }
      contextBlocks.push(
        `### CONTEXT FILE: ${contextFile}\n[TRUNCATED: remaining context budget ${remaining} characters]\n`
      );
      break;
    }
    contextBlocks.push(block);
    contextChars += block.length;
  }
  const contextBlock = contextBlocks.join('\n\n');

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

  const promptTokens = estimateTokens(`${systemPrompt}\n${userPrompt}`);
  if (promptTokens > MAX_INPUT_TOKENS) {
    console.error(
      `❌ Prompt is too large: ~${promptTokens} input tokens (limit: ${MAX_INPUT_TOKENS}).`
    );
    process.exit(1);
  }
  console.log(
    `📐 Prompt budget: ~${promptTokens}/${MAX_INPUT_TOKENS} input tokens; context: ${contextChars} chars.`
  );

  try {
    const startTime = Date.now();
    const response = await fetch('http://localhost:11434/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: MODEL,
        stream: true,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        options: {
          temperature: 0.15,
          num_ctx: OLLAMA_CONTEXT_SIZE,
          num_predict: 16384,
        },
      }),
    });
    if (!response.ok) {
      throw new Error(`Ollama API error (${response.status}): ${await response.text()}`);
    }

    const reply = await readOllamaChatStream(response);
    const elapsedSec = ((Date.now() - startTime) / 1000).toFixed(1);

    console.log(`⏱️ Qwen finished in ${elapsedSec}s. Parsing file blocks...`);
    const written = applyFileBlocks(reply);

    if (written.length === 0) {
      console.warn('⚠️ Qwen returned no ===FILE: ...=== blocks. Raw output saved for inspection.');
      const fallbackPath = summaryOut || `${taskFile}.qwen-raw.md`;
      fs.mkdirSync(path.dirname(path.resolve(process.cwd(), fallbackPath)), { recursive: true });
      fs.writeFileSync(fallbackPath, reply, 'utf-8');
      process.exitCode = 1;
      return;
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