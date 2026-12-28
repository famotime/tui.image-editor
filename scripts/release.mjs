import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  extractChangelogSection,
  getLatestChangelogSection,
  normalizeVersion,
} from './extract-changelog.mjs';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHANGELOG_PATH = path.join(ROOT_DIR, 'CHANGELOG.md');
const LERNA_PATH = path.join(ROOT_DIR, 'lerna.json');
const CORE_PKG_PATH = path.join(ROOT_DIR, 'apps/image-editor/package.json');
const REACT_PKG_PATH = path.join(ROOT_DIR, 'apps/react-image-editor/package.json');
const VUE_PKG_PATH = path.join(ROOT_DIR, 'apps/vue-image-editor/package.json');
const DTS_PATH = path.join(ROOT_DIR, 'apps/image-editor/index.d.ts');
const ROOT_PKG_PATH = path.join(ROOT_DIR, 'package.json');

function run(cmd, args, options = {}) {
  return execFileSync(cmd, args, {
    cwd: ROOT_DIR,
    encoding: 'utf8',
    shell: options.shell ?? false,
    stdio: options.capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
  });
}

function resolveNpmCliPath() {
  if (process.env.npm_execpath && fs.existsSync(process.env.npm_execpath)) {
    return process.env.npm_execpath;
  }
  const bundledCli = path.join(
    path.dirname(process.execPath),
    'node_modules',
    'npm',
    'bin',
    'npm-cli.js'
  );
  if (fs.existsSync(bundledCli)) {
    return bundledCli;
  }
  return null;
}

function runNpm(args, options = {}) {
  const npmCli = resolveNpmCliPath();
  if (npmCli) {
    return run(process.execPath, [npmCli, ...args], options);
  }
  return run(process.platform === 'win32' ? 'npm.cmd' : 'npm', args, {
    ...options,
    shell: process.platform === 'win32',
  });
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function writeJson(filePath, data) {
  const original = fs.readFileSync(filePath, 'utf8');
  const eol = original.includes('\r\n') ? '\r\n' : '\n';
  const serialized = `${JSON.stringify(data, null, 2).replace(/\n/g, eol)}${eol}`;
  fs.writeFileSync(filePath, serialized, 'utf8');
}

function bumpVersion(currentVersion, level) {
  const clean = normalizeVersion(currentVersion).split('-')[0];
  const [major, minor, patch] = clean.split('.').map(Number);

  if (level === 'major') {
    return `${major + 1}.0.0`;
  }
  if (level === 'minor') {
    return `${major}.${minor + 1}.0`;
  }
  if (level === 'patch') {
    return `${major}.${minor}.${patch + 1}`;
  }

  throw new Error(`不支持的递增级别: ${level}（可选: patch | minor | major）`);
}

function parseArgs(argv) {
  const options = {
    bump: null,
    version: null,
    draft: false,
    yes: false,
    dryRun: false,
    skipChecks: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--bump') {
      i += 1;
      options.bump = argv[i];
    } else if (arg === '--version') {
      i += 1;
      options.version = argv[i];
    } else if (arg === '--draft') {
      options.draft = true;
    } else if (arg === '--yes' || arg === '-y') {
      options.yes = true;
    } else if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg === '--skip-checks') {
      options.skipChecks = true;
    } else if (arg === '-h' || arg === '--help') {
      options.help = true;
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
      '  npm run release                         # 交互确认版本号（默认取 CHANGELOG 最新版本）与发布模式',
      '  npm run release:changelog               # 按 CHANGELOG 最新版本直发（免交互确认版本号，推送前仍需确认）',
      '  npm run release:draft                   # 草稿发布模式（不打本地 Tag，触发 GitHub Actions 生成 Draft Release）',
      '  npm run release:patch / minor / major   # 按 SemVer 递增目标版本',
      '',
      '可选参数:',
      '  --version <vX.Y.Z>   指定目标版本号',
      '  --bump <level>       指定递增级别 (patch | minor | major)',
      '  --draft              生成草稿 Release（跳过本地打 Tag）',
      '  --dry-run            演练模式：仅打印将执行的操作，不修改文件/提交/推送',
      '  --skip-checks        跳过本地 lint/test:types/test 预检',
      '  --yes, -y            跳过版本号与模式交互确认（git push 前仍需确认）',
    ].join('\n')
  );
}

function checkGitTagExists(tag) {
  const local = run('git', ['tag', '--list', tag], { capture: true }).trim();
  if (local === tag) {
    return 'local';
  }
  try {
    const remote = run('git', ['ls-remote', '--tags', 'origin', `refs/tags/${tag}`], {
      capture: true,
    }).trim();
    if (remote) {
      return 'remote';
    }
  } catch {
    // 离线或无远端访问权限时不阻断本地预览
  }
  return null;
}

function syncVersionFiles(version) {
  const lerna = readJson(LERNA_PATH);
  lerna.version = version;
  writeJson(LERNA_PATH, lerna);

  const corePkg = readJson(CORE_PKG_PATH);
  corePkg.version = version;
  writeJson(CORE_PKG_PATH, corePkg);

  const reactPkg = readJson(REACT_PKG_PATH);
  reactPkg.version = version;
  reactPkg.dependencies['tui-image-editor'] = `^${version}`;
  writeJson(REACT_PKG_PATH, reactPkg);

  const vuePkg = readJson(VUE_PKG_PATH);
  vuePkg.version = version;
  vuePkg.dependencies['tui-image-editor'] = `^${version}`;
  writeJson(VUE_PKG_PATH, vuePkg);

  const rootPkg = readJson(ROOT_PKG_PATH);
  const tsVersion = /[0-9.]+/.exec(rootPkg.devDependencies.typescript)[0];
  const dtsOriginal = fs.readFileSync(DTS_PATH, 'utf8');
  const eol = dtsOriginal.includes('\r\n') ? '\r\n' : '\n';
  const rows = dtsOriginal.split(/\r?\n/);
  rows.splice(
    0,
    2,
    `// Type definitions for TOAST UI Image Editor v${version}`,
    `// TypeScript Version: ${tsVersion}`
  );
  fs.writeFileSync(DTS_PATH, rows.join(eol), 'utf8');

  runNpm(['install', '--package-lock-only', '--ignore-scripts']);
}

function printDraftFallback(tag) {
  console.log('\n未检测到可用的 GitHub CLI (gh)，请在代码推送后手动触发草稿发布：');
  console.log('1. 打开 GitHub 仓库 → Actions → "Release" 工作流');
  console.log('2. 点击 "Run workflow"');
  console.log(`3. 填写 version: ${tag}，勾选 draft: true，点击运行`);
}

async function askConfirm(rl, question, defaultYes = false) {
  const hint = defaultYes ? '[Y/n]' : '[y/N]';
  const answer = (await rl.question(`${question} ${hint}: `)).trim().toLowerCase();
  if (!answer) {
    return defaultYes;
  }
  return answer === 'y' || answer === 'yes';
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    printHelp();
    return;
  }

  // 1. 工作区洁净度硬校验
  const dirtyStatus = run('git', ['status', '--porcelain'], { capture: true }).trim();
  if (dirtyStatus) {
    console.error('❌ 工作区存在未提交改动，已阻断发版（请先提交或 stash）：');
    console.error(dirtyStatus);
    process.exit(1);
  }

  const branch = run('git', ['branch', '--show-current'], { capture: true }).trim();
  const currentCoreVersion = readJson(CORE_PKG_PATH).version;
  if (!fs.existsSync(CHANGELOG_PATH)) {
    throw new Error('根目录缺少 CHANGELOG.md，无法执行发版');
  }
  const changelogContent = fs.readFileSync(CHANGELOG_PATH, 'utf8');

  // 2. 计算候选目标版本
  let targetVersion;
  if (options.version) {
    targetVersion = normalizeVersion(options.version);
  } else if (options.bump) {
    targetVersion = bumpVersion(currentCoreVersion, options.bump);
  } else {
    targetVersion = getLatestChangelogSection(changelogContent).version;
  }

  let isDraft = options.draft;
  const rl = options.yes || options.dryRun ? null : readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  try {
    if (rl) {
      if (branch !== 'master') {
        const proceedBranch = await askConfirm(
          rl,
          `⚠️ 当前分支为 "${branch}"（非 master），是否继续?`,
          false
        );
        if (!proceedBranch) {
          console.log('已取消发版。');
          return;
        }
      }

      const inputVersion = (
        await rl.question(`请输入目标版本号（当前: v${currentCoreVersion}，默认: v${targetVersion}）: `)
      ).trim();
      if (inputVersion) {
        targetVersion = normalizeVersion(inputVersion);
      }

      if (!options.draft) {
        const mode = (
          await rl.question('选择发布模式：[1] 正式发布（打 Tag 并推送） / [2] 草稿发布（不打 Tag）[1/2]: ')
        ).trim();
        isDraft = mode === '2';
      }
    }

    const tag = `v${targetVersion}`;
    const isPrerelease = /-(alpha|beta|rc)/i.test(tag);

    // 3. 校验 CHANGELOG 段落存在且非空（Fail-fast）
    extractChangelogSection(changelogContent, targetVersion);

    // 4. 校验 Tag 是否重复（正式发布模式下）
    if (!isDraft) {
      const existingTag = checkGitTagExists(tag);
      if (existingTag) {
        throw new Error(`Tag ${tag} 已存在于${existingTag === 'local' ? '本地' : '远程仓库'}，请使用新版本号`);
      }
    }

    console.log('\n=== 发版计划 ===');
    console.log(`当前分支: ${branch}`);
    console.log(`当前版本: v${currentCoreVersion}`);
    console.log(`目标版本: ${tag}${isPrerelease ? ' (Prerelease)' : ''}`);
    console.log(`发布模式: ${isDraft ? 'Draft 草稿（不打本地 Tag）' : '正式发布（打附注 Tag）'}`);
    console.log('将同步以下文件:');
    console.log('  - lerna.json');
    console.log('  - apps/image-editor/package.json');
    console.log('  - apps/react-image-editor/package.json');
    console.log('  - apps/vue-image-editor/package.json');
    console.log('  - apps/image-editor/index.d.ts');
    console.log('  - package-lock.json');
    console.log(`Commit 信息: chore(release): 升级版本至 ${tag}`);

    if (options.dryRun) {
      console.log('\n✅ [dry-run] 预检通过，未修改任何文件或 Git 状态。');
      return;
    }

    if (rl) {
      const confirmed = await askConfirm(rl, '\n确认执行版本号同步与本地 Commit?', false);
      if (!confirmed) {
        console.log('已取消发版。');
        return;
      }
    }

    // 5. 本地质量门禁
    if (!options.skipChecks) {
      console.log('\n正在执行本地质量门禁...');
      run('node', ['--test', 'scripts/extract-changelog.test.mjs']);
      runNpm(['run', 'lint']);
      runNpm(['run', 'test:types']);
      runNpm(['test']);
    }

    // 6. 同步版本文件并提交
    syncVersionFiles(targetVersion);
    run('git', [
      'add',
      'lerna.json',
      'apps/image-editor/package.json',
      'apps/react-image-editor/package.json',
      'apps/vue-image-editor/package.json',
      'apps/image-editor/index.d.ts',
      'package-lock.json',
    ]);

    const staged = run('git', ['diff', '--cached', '--name-only'], { capture: true }).trim();
    if (staged) {
      run('git', ['commit', '-m', `chore(release): 升级版本至 ${tag}`]);
      console.log(`✅ 已创建本地提交: chore(release): 升级版本至 ${tag}`);
    } else {
      console.log('ℹ️ 所有版本文件已与目标版本一致，跳过提交。');
    }

    if (!isDraft) {
      run('git', ['tag', '-a', tag, '-m', `Release ${tag}`]);
      console.log(`✅ 已创建本地附注 Tag: ${tag}`);
    }

    // 7. 推送前必须显式确认（无 rl 时仅输出命令）
    if (!rl) {
      console.log('\n本地准备已完成，请人工复核后执行推送：');
      console.log(`  git push origin ${branch}`);
      if (!isDraft) {
        console.log(`  git push origin ${tag}`);
      } else {
        console.log(`  gh workflow run release.yml -f version=${tag} -f draft=true`);
      }
      return;
    }

    const shouldPush = await askConfirm(
      rl,
      isDraft
        ? `是否推送分支 "${branch}" 到 origin 并触发草稿发布 workflow?`
        : `是否推送分支 "${branch}" 与 Tag "${tag}" 到 origin?`,
      false
    );
    if (!shouldPush) {
      console.log('\n已保留本地提交/Tag，未推送。稍后可手动执行：');
      console.log(`  git push origin ${branch}`);
      if (!isDraft) {
        console.log(`  git push origin ${tag}`);
      }
      return;
    }

    run('git', ['push', 'origin', branch]);
    if (!isDraft) {
      run('git', ['push', 'origin', tag]);
      console.log(`\n🎉 已推送 ${tag}，请前往 GitHub Actions 查看 Release 流水线进度。`);
    } else {
      try {
        run('gh', ['workflow', 'run', 'release.yml', '-f', `version=${tag}`, '-f', 'draft=true']);
        console.log(`\n🎉 已触发草稿发布 workflow（${tag}），请在 GitHub Releases 审核后发布。`);
      } catch {
        printDraftFallback(tag);
      }
    }
  } finally {
    rl?.close();
  }
}

main().catch((error) => {
  console.error(`\n❌ ${error.message}`);
  process.exit(1);
});
