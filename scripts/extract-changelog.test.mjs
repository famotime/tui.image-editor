import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractChangelogSection,
  getLatestChangelogSection,
  normalizeVersion,
  parseChangelogSections,
} from './extract-changelog.mjs';

const SAMPLE_CHANGELOG = `# 更新日志 (Changelog)

## [Unreleased]

### 新增
- 待发布条目

## [v3.16.0-beta.1] - 2026-12-30

### 新增
- 测试预发布特性

## [v3.15.3] - 2026-12-28

### 修复
- 修复图标模式拖动问题

\`\`\`markdown
## [v9.9.9] - 2099-01-01
示例代码中的标题不应被解析
\`\`\`

## [3.15.2] - 2026-10-01

### 改进
- 支持无 v 前缀版本标题

## [v3.15.1] - 2026-09-01
`;

describe('extract-changelog', () => {
  it('normalizeVersion 支持带/不带 v 前缀与预发布后缀', () => {
    assert.equal(normalizeVersion('v3.15.3'), '3.15.3');
    assert.equal(normalizeVersion('3.15.3'), '3.15.3');
    assert.equal(normalizeVersion(' v3.16.0-rc.1 '), '3.16.0-rc.1');
    assert.throws(() => normalizeVersion('invalid'), /无效的版本号格式/);
  });

  it('parseChangelogSections 跳过 Unreleased 与代码块内的伪标题', () => {
    const sections = parseChangelogSections(SAMPLE_CHANGELOG);
    assert.deepEqual(
      sections.map((s) => s.version),
      ['3.16.0-beta.1', '3.15.3', '3.15.2', '3.15.1']
    );
  });

  it('getLatestChangelogSection 返回跳过 Unreleased 后的最新版本', () => {
    const latest = getLatestChangelogSection(SAMPLE_CHANGELOG);
    assert.equal(latest.version, '3.16.0-beta.1');
    assert.match(latest.body, /测试预发布特性/);
  });

  it('extractChangelogSection 精准提取带代码块的版本段落', () => {
    const section = extractChangelogSection(SAMPLE_CHANGELOG, 'v3.15.3');
    assert.equal(section.version, '3.15.3');
    assert.match(section.body, /修复图标模式拖动问题/);
    assert.match(section.body, /示例代码中的标题不应被解析/);
    assert.doesNotMatch(section.body, /支持无 v 前缀版本标题/);
  });

  it('extractChangelogSection 兼容无 v 前缀的标题与入参', () => {
    const section = extractChangelogSection(SAMPLE_CHANGELOG, 'v3.15.2');
    assert.equal(section.version, '3.15.2');
    assert.match(section.body, /支持无 v 前缀版本标题/);

    const sectionNoPrefix = extractChangelogSection(SAMPLE_CHANGELOG, '3.16.0-beta.1');
    assert.equal(sectionNoPrefix.version, '3.16.0-beta.1');
  });

  it('缺失版本或空正文时抛出错误（Fail-fast）', () => {
    assert.throws(
      () => extractChangelogSection(SAMPLE_CHANGELOG, 'v4.0.0'),
      /未在 CHANGELOG\.md 中找到版本 \[v4\.0\.0\]/
    );
    assert.throws(
      () => extractChangelogSection(SAMPLE_CHANGELOG, 'v3.15.1'),
      /更新日志正文为空/
    );
  });
});
