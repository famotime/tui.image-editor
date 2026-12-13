# 重构计划

## 1. 项目快照

- 生成日期：2026-12-13
- 范围：`tui.image-editor` monorepo，重点聚焦核心包 `apps/image-editor`（在上一轮 RF-001~RF-006 之后新增了状态机、功能开关、图层面板、压缩/缩放/套索/标注/橡皮擦等能力），兼顾 React/Vue wrapper 回归验证。
- 目标：在不改变公开 API、事件契约与用户可见编辑行为的前提下，解决测试基线对静态功能开关的耦合、拆分膨胀的编排与视图模块、消除跨组件重复逻辑并降低 ESLint 圈复杂度告警。
- 文档刷新目标：`docs/project-structure.md`、`README.md`、`AGENTS.md`（按精简原则同步）。

### 基线验证现状（2026-12-13 实测）

- `apps/image-editor` Jest：`36 passed / 4 failed` suites（`436 passed / 11 failed / 447 total` tests，17 snapshots passed）
  - **基线失败隔离结论**：4 个失败套件（`tests/ui.spec.js`、`tests/persistence.spec.js`、`tests/featureFlags.spec.js`、`tests/helpMenu.spec.js`）均由同一原因导致——[featureFlags.js](apps/image-editor/src/js/featureFlags/featureFlags.js) 当前配置了构建期裁剪值（`menus.mask: false`、`menus.filter: false`、`helpMenus.addImage: false`、`panels.layer: false`），而这 4 个测试文件直接依赖“默认全开”的全局 `FEATURE_FLAGS` 单例。
- `apps/react-image-editor` Jest：`1 passed` suite（`3 passed` tests）
- `apps/vue-image-editor` Jest：`1 passed` suite（`2 passed` tests）
- `apps/image-editor` 类型检查（`npm run test:types`）：通过
- ESLint（`npm run lint`）：`0 errors, 28 warnings`（全部为 `complexity > 6` 圈复杂度警告，集中在 `ui/layer.js`、`ui.js`、`action.js`、`component/cropper.js`、`component/zoom.js`、`component/resize.js`、`component/flip.js`、`component/rotation.js`、`graphics.js` 等）。

## 2. 架构与模块分析

| 模块 | 关键文件 | 当前职责 | 主要痛点 | 测试覆盖情况 |
| --- | --- | --- | --- | --- |
| 功能开关与 UI 门禁 | `apps/image-editor/src/js/featureFlags/featureFlags.js` | 构建期静态裁剪左侧工具、帮助按钮与图层面板 | 测试直接断言或依赖全局 `FEATURE_FLAGS` 全开，构建期定制会导致 4 个单测套件失败 | `featureFlags.spec.js`、`helpMenu.spec.js`、`ui.spec.js`、`persistence.spec.js` 受全局开关影响 |
| UI 主编排与浮动面板/溢出菜单 | `apps/image-editor/src/js/ui.js`（2495 行） | 布局构建、菜单/子菜单切换、左右浮动面板拖拽/折叠/防越界、工具栏/子菜单响应式溢出更多菜单、拖拽上传与粘贴 | 从 781 行膨胀至 2495 行；左右面板拖拽（`_attachPaletteDragEvent` 与 `_attachLayerPaletteDragEvent`）几乎全量重复；溢出菜单逻辑（~515 行）混杂在主类中；4 处 `eslint-disable complexity` 与 4 个复杂度 warning | `ui.spec.js`（当前基线失败）、`persistence.spec.js`（当前基线失败） |
| 动作映射层 | `apps/image-editor/src/js/action.js`（1554 行） | 通过 mixin 绑定 UI 动作到命令和 Canvas 操作 | `_drawAction` 嵌有 ~300 行 SVG 路径切线几何与箭头绘制及 `canvas.on` 监听；`_layerAction` 存在 `id === 'background'` 重复分支及复杂度 7/10 告警；4 个复杂度 warning | `action.spec.js`、`layerManagement.spec.js`，缺少箭头几何单元覆盖 |
| 图层管理面板与模板 | `apps/image-editor/src/js/ui/layer.js`（640 行）、`src/js/ui/template/submenu/layer.js`（40 行） | 图层列表渲染、显隐/锁定/删除/克隆/排序/透明度和拖拽重排 | 单个文件有 6 个复杂度 warning（`refresh` 达 21、`_getLayerLabel` 11、`_attachDomEvents` 10、`_onListClick` 9）；HTML 模板拼接逻辑集中在 `refresh()` | `layerManagement.spec.js` 覆盖部分命令，UI 交互层单测薄弱 |
| Fabric 图形核心 | `apps/image-editor/src/js/graphics.js`（2147 行） | Canvas 实例管理、组件与状态机驱动、复制粘贴、拖拽克隆与 `relatedObj` 同步 | 膨胀至 2147 行；拖拽克隆（`_startDragClone`、`_handleDragInteraction`、`_syncRelatedObject`）与 `relatedObj` 链路内嵌在核心类；`_callbackAfterLoadingImageObject` 复杂度 9 | `graphics.spec.js`、`editorStateMachine.spec.js`、`stateMachineEdgeCases.spec.js` |
| 功能组件层 | `src/js/component/flip.js`、`rotation.js`、`cropper.js`、`resize.js`、`zoom.js`（988 行） | 多图层目标裁剪/翻转/旋转、画布与对象尺寸同步、缩放滚动条 | `Flip._getTarget` 与 `Rotation._getTarget` 完全重复（复杂度均为 8）；`Resize._applyDimensions` 与 `Zoom._changeScrollState` 重复同步 `wrapperEl`/`lowerCanvasEl`/`upperCanvasEl` 尺寸；`Cropper._cropObjectToDataURL` 复杂度 15 | `flip.spec.js`、`rotation.spec.js`、`cropper.spec.js`、`resize.spec.js`、`zoom.spec.js` |
| 主入口与快捷键编排 | `apps/image-editor/src/js/imageEditor.js`（1981 行） | 公开 API 门面、Invoker/Graphics/UI 协调、全局快捷键分发 | 体积 1981 行，`_onKeyDown` 禁用复杂度检查且同时处理输入态守卫、修饰键快捷键和删除/方向键微调 | `imageEditor.spec.js`、`promiseApi.spec.js` |

## 3. 按优先级排序的重构待办

| ID | 优先级 | 模块/场景 | 涉及文件 | 重构目标 | 风险等级 | 重构前测试清单 | 文档影响 | 状态 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| RF-001 | P0 | 测试基线与构建期 `FEATURE_FLAGS` 解耦 | `apps/image-editor/tests/ui.spec.js`、`tests/persistence.spec.js`、`tests/featureFlags.spec.js`、`tests/helpMenu.spec.js`（及按需确认 `src/js/featureFlags/featureFlags.js`） | 隔离构建期定制开关对测试套件的破坏（在测试中显式恢复/注入开关，明确区分“默认契约测试”与“当前构建配置”，使核心包全套基线稳定转绿） | 低 | - [x] `featureFlags.spec.js` 验证开关查询 API 与自定义 flags 覆盖逻辑；- [x] `helpMenu.spec.js` 传入显式 flags 验证分组与折叠；- [x] `ui.spec.js` 在 `beforeEach`/`afterEach` 隔离 `FEATURE_FLAGS`；- [x] `persistence.spec.js` 在 `panels.layer` 启用态下验证图层面板恢复 | `docs/project-structure.md`：无影响；`README.md`：无影响 | done |
| RF-002 | P0 | `Ui` 浮动面板管理与溢出菜单拆分 | `apps/image-editor/src/js/ui.js`、新增 `src/js/ui/paletteManager.js`、`src/js/ui/overflowMenu.js`、`tests/ui.spec.js`、`tests/persistence.spec.js` | 将左右浮动面板拖拽/折叠/限位/恢复拆至 `PaletteManager`，消除 ~105 行重复拖拽逻辑；将顶部帮助栏与子菜单溢出计算/下拉渲染拆至 `OverflowMenu`，大幅瘦身 `ui.js`（预计减少 ~750 行）并保证事件清理无遗漏 | 高 | - [x] 左右面板拖拽、边界钳制、折叠切换与持久化读写；- [x] 顶部帮助栏溢出收起与状态同步；- [x] 子菜单溢出收集、代理点击与切换重置；- [x] `ui.destroy()` 完整解绑所有监听器与 `ResizeObserver` | `docs/project-structure.md`：记录 `paletteManager.js` 与 `overflowMenu.js`；`README.md`：无用户 API 变化 | done |
| RF-003 | P0 | `action.js` 箭头绘制几何拆解与图层动作精简 | `apps/image-editor/src/js/action.js`、新增 `src/js/helper/arrowDrawHelper.js`、相关单元测试 | 将 `_drawAction` 中 SVG 路径切线计算、自由曲线/直线箭头渲染与 Canvas 事件挂载抽离为 `arrowDrawHelper.js`（并支持防重复与清理）；提取 `_layerAction` 共享目标解析与状态应用函数，消除 `setLayerVisibility`/`setLayerLock` 复杂度警告 | 高 | - [x] 自由画笔路径单/双箭头端点头尾坐标与切线方向；- [x] 直线 `fabric.Line` 单/双箭头渲染；- [x] 重复切换 draw 模式不重复绑定箭头监听器；- [x] 图层显隐、锁定与背景图解锁行为不变 | `docs/project-structure.md`：补充 `helper/arrowDrawHelper.js`；`README.md`：无用户 API 变化 | done |
| RF-004 | P1 | `Graphics` 拖拽克隆与加载回调拆解 | `apps/image-editor/src/js/graphics.js`、新增 `src/js/helper/dragCloneHelper.js`、`tests/graphics.spec.js` | 抽离 `_startDragClone`、`_handleDragInteraction`、`_syncRelatedObject` 及 `relatedObj` 重连逻辑为独立 helper，降低 `graphics.js` 状态耦合；拆解 `_callbackAfterLoadingImageObject` 消除复杂度警告 | 高 | - [x] 修饰键拖拽单对象与选区组克隆并触发 `ADD_OBJECT`；- [x] `relatedObj` 跟随同步移动与粘贴后重连；- [x] Shift 轴线约束移动；- [x] 图片加载回调（`isResetZoom`/尺寸同步）行为不变 | `docs/project-structure.md`：补充 `helper/dragCloneHelper.js`；`README.md`：无用户 API 变化 | done |
| RF-005 | P1 | `Component` 多图层目标解析与 Canvas 尺寸同步统一 | `apps/image-editor/src/js/interface/component.js`、`component/flip.js`、`component/rotation.js`、`component/resize.js`、`component/zoom.js`、`component/cropper.js` | 在 `Component` 基类（或共享 helper）统一 `Flip`/`Rotation` 完全重复的 `_getTarget`；提取 `syncCanvasDomDimension` 消除 `Resize` 与 `Zoom` 重复操作 `wrapperEl`/`lowerCanvasEl`/`upperCanvasEl`；拆解 `Cropper._cropObjectToDataURL` 与 `Zoom._changeScrollState` 降低复杂度 | 中 | - [x] 选中图层图片与未选中（底图）模式下 `Flip`/`Rotation` 目标识别；- [x] `Resize` 与 `Zoom` 后 DOM 包装及上下层 canvas 尺寸与 CSS 一致；- [x] 指定对象局部裁剪 `_cropObjectToDataURL` 正常回退与导出 | `docs/project-structure.md`：记录共享辅助边界；`README.md`：无用户 API 变化 | done |
| RF-006 | P1 | `Layer` UI 面板与模板复杂度治理 | `apps/image-editor/src/js/ui/layer.js`、`apps/image-editor/src/js/ui/template/submenu/layer.js`、新增/补充 `tests/layerManagement.spec.js` | 用类型映射表替代 `_getLayerLabel` 多层 `if`；拆分图层项与底图项 HTML 构建函数简化 `refresh()`；用动作分发表清理 `_onListClick` 与 `_attachDomEvents`；简化模板本地化查找表 | 中 | - [x] 图层列表按倒序渲染普通图层与底图；- [x] 显隐、锁定/解锁背景、克隆、删除、重命名与排序交互；- [x] `Layer.destroy()` 解绑 Canvas 监听器 | `docs/project-structure.md`：更新 `ui/layer.js` 职责说明；`README.md`：无用户 API 变化 | done |
| RF-007 | P2 | `ImageEditor` 快捷键与事件编排精简 | `apps/image-editor/src/js/imageEditor.js`、`tests/imageEditor.spec.js` | 拆解 `_onKeyDown` 为输入态守卫、修饰键快捷键表（复制/粘贴/撤销/重做）与对象操作（删除/方向键微调）辅助方法，移除 `eslint-disable complexity` | 低 | - [x] 输入框/文本编辑态下不拦截快捷键；- [x] Ctrl/Cmd + C/V/Z/Y、Delete/Backspace、方向键微调既有行为完全保留 | `docs/project-structure.md`：刷新最终结构与命令清单；`README.md` & `AGENTS.md`：同步最新特性与模块指引 | done |

优先级说明：
- `P0`：基线恢复及高膨胀/高耦合关键路径，优先执行并先补测试。
- `P1`：中等风险或跨模块重复/复杂度治理，放在 `P0` 之后。
- `P2`：低风险门面清理与文档收尾，最后执行。

状态说明：
- `pending`
- `in_progress`
- `done`
- `blocked`

## 4. 执行日志

| ID | 开始日期 | 结束日期 | 验证命令 | 结果 | 已刷新文档 | 备注 |
| --- | --- | --- | --- | --- | --- | --- |
| RF-001 | 2026-12-13 | 2026-12-13 | `npm --prefix apps/image-editor test -- --runInBand` | pass | 待最终统一刷新 | 保留 `featureFlags.js` 当前配置，在 4 个测试文件中实现开关隔离与显式传参，40 suites / 447 tests / 17 snapshots 全部通过 |
| RF-002 | 2026-12-13 | 2026-12-13 | `npm --prefix apps/image-editor test -- --runInBand tests/ui.spec.js tests/persistence.spec.js tests/paletteManager.spec.js tests/overflowMenu.spec.js`; `npm --prefix apps/image-editor test -- --runInBand`; `npx eslint ...` | pass | 待最终统一刷新 | 抽离 `PaletteManager` 与 `OverflowMenu`，`ui.js` 减少约 950 行；新增 2 个单元测试套件，42 suites / 456 tests / 17 snapshots 全部通过 |
| RF-003 | 2026-12-13 | 2026-12-13 | `npm --prefix apps/image-editor test -- --runInBand tests/action.spec.js tests/arrowDrawHelper.spec.js tests/layerManagement.spec.js tests/line.spec.js tests/arrowLine.spec.js`; `npm --prefix apps/image-editor test -- --runInBand`; `npx eslint ...` | pass | 待最终统一刷新 | 抽离 `arrowDrawHelper.js` 并精简 `_layerAction`，`action.js` 减少约 306 行；新增 `arrowDrawHelper.spec.js`，43 suites / 466 tests / 17 snapshots 全部通过 |
| RF-004 | 2026-12-13 | 2026-12-13 | `npm --prefix apps/image-editor test -- --runInBand tests/graphics.spec.js tests/graphicsRegistry.spec.js tests/editorStateMachine.spec.js tests/stateMachineEdgeCases.spec.js`; `npm --prefix apps/image-editor test -- --runInBand`; `npx eslint ...` | pass | 待最终统一刷新 | 抽离 `dragCloneHelper.js` 并拆分 `_callbackAfterLoadingImageObject`，`graphics.js` 减少约 202 行；43 suites / 469 tests / 17 snapshots 全部通过 |
| RF-005 | 2026-12-13 | 2026-12-13 | `npm --prefix apps/image-editor test -- --runInBand tests/resize.spec.js tests/flip.spec.js tests/rotation.spec.js tests/cropper.spec.js tests/zoom.spec.js tests/layerManagement.spec.js`; `npm --prefix apps/image-editor test -- --runInBand`; `npx eslint ...` | pass | 待最终统一刷新 | 在 `Component` 统一 `getTargetImageObject` 与 `syncCanvasDomDimension`，消除 `Flip`/`Rotation` 与 `Resize`/`Zoom` 重复，拆解 `Cropper._cropObjectToDataURL`；43 suites / 470 tests / 17 snapshots 全部通过 |
| RF-006 | 2026-12-13 | 2026-12-13 | `npm --prefix apps/image-editor test -- --runInBand tests/layerManagement.spec.js tests/action.spec.js`; `npm --prefix apps/image-editor test -- --runInBand`; `npx eslint ...` | pass | 待最终统一刷新 | 重构 `ui/layer.js` 与 `template/submenu/layer.js`，消除模板及事件处理复杂度告警；43 suites / 472 tests / 17 snapshots 全部通过 |
| RF-007 | 2026-12-13 | 2026-12-13 | `npm --prefix apps/image-editor test -- --runInBand tests/imageEditor.spec.js tests/promiseApi.spec.js`; `npm --prefix apps/image-editor test -- --runInBand`; `npm --prefix apps/react-image-editor test -- --runInBand`; `npm --prefix apps/vue-image-editor test -- --runInBand`; `npm run test:types`; `npm run lint`; `npm run build` | pass | `docs/project-structure.md`、`README.md`、`AGENTS.md` | 拆解 `ImageEditor._onKeyDown` 并移除 `eslint-disable complexity`；核心包 43 suites / 473 tests / 17 snapshots、React 3 tests、Vue 2 tests、`test:types`、`lint`（0 errors）与全包 `build`（3 packages）全部通过 |

## 5. 决策与确认

- 用户批准的条目：RF-001、RF-002、RF-003、RF-004、RF-005、RF-006、RF-007（2026-12-13），保留 `featureFlags.js` 当前构建配置。
- 延后的条目：暂无。
- 阻塞条目及原因：暂无（RF-001 已解除基线阻塞，核心包测试全绿）。

## 6. 文档刷新

- `docs/project-structure.md`：已刷新，完整补充 `editorStateMachine.js`、`featureFlags.js`、`action.js`、`interface/component.js`、`helper/arrowDrawHelper.js`、`helper/dragCloneHelper.js`、`ui/paletteManager.js`、`ui/overflowMenu.js`、`ui/layer.js`、`ui/persistenceManager.js`、`extension/*` 与测试/Lint 命令。
- `README.md`：已同步 Features 清单（含图层管理、压缩、调整尺寸、套索、马赛克、标注、橡皮擦、Feature Flags）、开发/测试/Lint 命令与依赖版本。
- `AGENTS.md`：已精简同步 `editorStateMachine.js`、`interface/component.js`、`helper/*`、`ui/paletteManager.js`、`ui/overflowMenu.js`、`featureFlags` 与新增测试清单。
- 最终同步检查：已完成，RF-001 ~ RF-007 全部为 `done`，所有代码改动、测试与文档已同步落盘。

## 7. 下一步

1. 请用户审阅当前工作区改动与测试/构建结果，确认后可按约定提交本地 Git Commit（本轮未自动执行 `git commit` 或 `git push`）。
2. 如需进一步压降剩余圈复杂度 warning，可后续针对 `ui.js._makeUiElement` 与 `ui/layer.js.refresh` 单独做精细化拆分。
