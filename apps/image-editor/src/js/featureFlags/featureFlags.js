/**
 * 功能开关（Feature Flags）构建期配置
 *
 * 编辑下方 FEATURE_FLAGS 常量来控制发布版本中启用哪些功能。
 * 修改后需重新构建（npm run build）才能生效。
 * 开关为纯构建期常量：关闭某功能时，其 UI 入口不渲染（优先级高于运行时的
 * includeUI.menu 配置），但底层 Command、Canvas API 与快捷键仍保留，确保外部
 * 集成逻辑不受影响。
 *
 * 各开关控制的入口范围：
 *   menus.*     — 左侧主工具栏按钮及对应子面板（16 个工具）
 *   helpMenus.* — 顶部帮助栏按钮（14 个动作按钮），整组关闭时自动隐藏分隔符
 *   panels.layer — 右侧图层面板整块开关
 */

/** 默认左侧主工具栏菜单顺序 */
export const DEFAULT_MENUS = [
  'resize',
  'crop',
  'flip',
  'rotate',
  'stitch',
  'compress',
  'draw',
  'eraser',
  'lasso',
  'shape',
  'icon',
  'text',
  'mosaic',
  'annotation',
  'mask',
  'filter',
];

// ── 编辑此对象来控制功能可见性（仅显式设为 false 时禁用） ──

export const FEATURE_FLAGS = {
  menus: {
    resize: true,
    compress: true,
    crop: true,
    flip: true,
    rotate: true,
    stitch: true,
    draw: true,
    eraser: true,
    lasso: true,
    shape: true,
    icon: false,
    text: true,
    mask: false,
    filter: false,
    mosaic: true,
    annotation: true,
  },
  helpMenus: {
    zoomIn: true,
    zoomOut: true,
    zoomReset: true,
    hand: true,
    undo: true,
    redo: true,
    history: true,
    reset: true,
    delete: true,
    deleteAll: true,
    viewOriginal: true,
    load: true,
    addImage: true,
    download: true,
  },
  panels: {
    layer: true,
  },
};

// ── 工具查询函数 ──

function isFlagEnabled(section, key, flags = FEATURE_FLAGS) {
  if (!key || !flags || !flags[section]) {
    return true;
  }

  return flags[section][key] !== false;
}

/**
 * 判断左侧主工具菜单是否启用
 * @param {string} menuName - 工具名称
 * @param {Object} [flags=FEATURE_FLAGS] - 可选的开关配置对象
 * @returns {boolean}
 */
export function isMenuEnabled(menuName, flags = FEATURE_FLAGS) {
  return isFlagEnabled('menus', menuName, flags);
}

/**
 * 判断左侧主工具菜单是否禁用
 * @param {string} menuName - 工具名称
 * @param {Object} [flags=FEATURE_FLAGS] - 可选的开关配置对象
 * @returns {boolean}
 */
export function isMenuDisabled(menuName, flags = FEATURE_FLAGS) {
  return !isMenuEnabled(menuName, flags);
}

/**
 * 判断顶部帮助栏按钮是否启用
 * @param {string} menuName - 帮助按钮名称
 * @param {Object} [flags=FEATURE_FLAGS] - 可选的开关配置对象
 * @returns {boolean}
 */
export function isHelpMenuEnabled(menuName, flags = FEATURE_FLAGS) {
  return isFlagEnabled('helpMenus', menuName, flags);
}

/**
 * 判断顶部帮助栏按钮是否禁用
 * @param {string} menuName - 帮助按钮名称
 * @param {Object} [flags=FEATURE_FLAGS] - 可选的开关配置对象
 * @returns {boolean}
 */
export function isHelpMenuDisabled(menuName, flags = FEATURE_FLAGS) {
  return !isHelpMenuEnabled(menuName, flags);
}

/**
 * 判断面板（如右侧图层面板）是否启用
 * @param {string} panelName - 面板名称
 * @param {Object} [flags=FEATURE_FLAGS] - 可选的开关配置对象
 * @returns {boolean}
 */
export function isPanelEnabled(panelName, flags = FEATURE_FLAGS) {
  return isFlagEnabled('panels', panelName, flags);
}

/**
 * 判断面板是否禁用
 * @param {string} panelName - 面板名称
 * @param {Object} [flags=FEATURE_FLAGS] - 可选的开关配置对象
 * @returns {boolean}
 */
export function isPanelDisabled(panelName, flags = FEATURE_FLAGS) {
  return !isPanelEnabled(panelName, flags);
}

/**
 * 根据 Feature Flags 过滤候选菜单列表（默认返回全部启用的标准菜单）
 * @param {Array.<string>} [candidateMenus=DEFAULT_MENUS] - 候选菜单列表
 * @param {Object} [flags=FEATURE_FLAGS] - 可选的开关配置对象
 * @returns {Array.<string>} 过滤后的菜单列表
 */
export function getEnabledMenus(candidateMenus = DEFAULT_MENUS, flags = FEATURE_FLAGS) {
  if (!Array.isArray(candidateMenus)) {
    return [];
  }

  return candidateMenus.filter((menuName) => isMenuEnabled(menuName, flags));
}
