import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SEMVER_PATTERN = /^v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?)$/;
const SECTION_HEADING_PATTERN = /^##\s+(?:\[([^\]]+)\]|(v?\d+\.\d+\.\d+(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?))(?:\s|$|-)/;

/**
 * 归一化版本号（移除可选的 v 前缀）
 * @param {string} rawVersion 原始版本字符串
 * @returns {string} 归一化后的 SemVer（如 3.15.3）
 */
export function normalizeVersion(rawVersion) {
  const trimmed = String(rawVersion ?? '').trim();
  const match = SEMVER_PATTERN.exec(trimmed);
  if (!match) {
    throw new Error(`无效的版本号格式: "${trimmed}"（示例: v3.15.3 或 3.15.3 或 v3.16.0-beta.1）`);
  }
  return match[1];
}

/**
 * 解析 CHANGELOG Markdown 中所有版本二级标题段落（跳过 Unreleased）
 * @param {string} content CHANGELOG.md 全文
 * @returns {Array<{ version: string, heading: string, body: string }>}
 */
export function parseChangelogSections(content) {
  const normalized = content.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const headings = [];

  let inFence = false;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) {
      continue;
    }

    const match = SECTION_HEADING_PATTERN.exec(line);
    if (match) {
      const token = (match[1] || match[2] || '').trim();
      headings.push({ lineIndex: i, heading: line, token });
    }
  }

  const sections = [];
  for (let i = 0; i < headings.length; i += 1) {
    const current = headings[i];
    const next = headings[i + 1];
    if (/^unreleased$/i.test(current.token)) {
      continue;
    }

    const semverMatch = SEMVER_PATTERN.exec(current.token);
    if (!semverMatch) {
      continue;
    }

    const startLine = current.lineIndex + 1;
    const endLine = next ? next.lineIndex : lines.length;
    const body = lines.slice(startLine, endLine).join('\n').trim();
    sections.push({
      version: semverMatch[1],
      heading: current.heading.trim(),
      body,
    });
  }

  return sections;
}

/**
 * 提取指定版本的 CHANGELOG 正文
 * @param {string} content CHANGELOG.md 全文
 * @param {string} rawVersion 目标版本号（支持带或不带 v 前缀）
 * @returns {{ version: string, heading: string, body: string }}
 */
export function extractChangelogSection(content, rawVersion) {
  const target = normalizeVersion(rawVersion);
  const sections = parseChangelogSections(content);
  const found = sections.find((section) => section.version === target);

  if (!found) {
    throw new Error(
      `未在 CHANGELOG.md 中找到版本 [v${target}] 的更新日志，请确认标题格式为 "## [v${target}] - YYYY-MM-DD"`
    );
  }
  if (!found.body) {
    throw new Error(`版本 [v${target}] 的更新日志正文为空，请先补充变更条目后再发布`);
  }

  return found;
}

/**
 * 获取 CHANGELOG.md 中最新的正式/预发布版本号（跳过 [Unreleased]）
 * @param {string} content CHANGELOG.md 全文
 * @returns {{ version: string, heading: string, body: string }}
 */
export function getLatestChangelogSection(content) {
  const sections = parseChangelogSections(content);
  if (sections.length === 0) {
    throw new Error('CHANGELOG.md 中未找到任何有效版本段落（格式示例: ## [v3.15.3] - 2026-12-28）');
  }
  return sections[0];
}

function parseArgs(argv) {
  const options = {
    version: null,
    latest: false,
    out: null,
    file: path.resolve(process.cwd(), 'CHANGELOG.md'),
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--latest') {
      options.latest = true;
    } else if (arg === '--out') {
      i += 1;
      options.out = argv[i];
      if (!options.out) {
        throw new Error('--out 需要指定输出文件路径');
      }
    } else if (arg === '--file') {
      i += 1;
      options.file = path.resolve(process.cwd(), argv[i] || '');
    } else if (arg === '-h' || arg === '--help') {
      options.help = true;
    } else if (!arg.startsWith('-') && !options.version) {
      options.version = arg;
    } else {
      throw new Error(`未知参数: ${arg}`);
    }
  }

  return options;
}

function printHelp() {
  console.log(
    [
      '用法:',
      '  node scripts/extract-changelog.mjs <version> [--out <file>] [--file <changelog>]',
      '  node scripts/extract-changelog.mjs --latest [--file <changelog>]',
      '',
      '示例:',
      '  npm run changelog:extract -- v3.15.3',
      '  npm run changelog:extract -- v3.15.3 --out RELEASE_NOTES.md',
      '  npm run changelog:extract -- --latest',
    ].join('\n')
  );
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    printHelp();
    return;
  }

  if (!fs.existsSync(options.file)) {
    throw new Error(`找不到 CHANGELOG 文件: ${options.file}`);
  }

  const content = fs.readFileSync(options.file, 'utf8');

  if (options.latest) {
    const latest = getLatestChangelogSection(content);
    process.stdout.write(`v${latest.version}\n`);
    return;
  }

  if (!options.version) {
    printHelp();
    process.exitCode = 1;
    return;
  }

  const section = extractChangelogSection(content, options.version);
  const output = `${section.body}\n`;

  if (options.out) {
    const outPath = path.resolve(process.cwd(), options.out);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, output, 'utf8');
    console.log(`已提取版本 v${section.version} 的更新日志至 ${options.out}`);
  } else {
    process.stdout.write(output);
  }
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  try {
    main();
  } catch (error) {
    console.error(`❌ ${error.message}`);
    process.exit(1);
  }
}
