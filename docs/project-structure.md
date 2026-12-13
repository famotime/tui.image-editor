# Project Structure

This repository is a Lerna and npm workspaces monorepo. Package source is under `apps/*`; root scripts dispatch package builds through Lerna.

## Packages

- `apps/image-editor`: core JavaScript image editor package (`tui-image-editor`).
- `apps/react-image-editor`: React wrapper around `tui-image-editor`.
- `apps/vue-image-editor`: Vue 2 wrapper around `tui-image-editor`.

## Core Package Layout

- `apps/image-editor/src/index.js`: public entry point. Loads CSS, command registrations, feature flag exports, and exports `ImageEditor`.
- `apps/image-editor/src/js/imageEditor.js`: public API facade and coordinator for `Invoker`, `Graphics`, `Ui`, command execution, keyboard shortcuts, and external events.
- `apps/image-editor/src/js/action.js`: UI action mixin mapping UI interactions to commands and component calls.
- `apps/image-editor/src/js/graphics.js`: Fabric canvas owner. Manages canvas objects, drawing mode lifecycle via `EditorStateMachine`, component lookup, copy/paste, zoom, and image dimensions.
- `apps/image-editor/src/js/graphicsRegistry.js`: factory list for Graphics components and drawing modes.
- `apps/image-editor/src/js/editorStateMachine.js`: explicit drawing mode state machine handling valid transitions, persistent modes, and mode suspend/restore.
- `apps/image-editor/src/js/interface/component.js`: base `Component` class providing shared target image resolution (`getTargetImageObject`) and DOM dimension sync (`syncCanvasDomDimension`).
- `apps/image-editor/src/js/component/*`: feature components (`annotation`, `compress`, `cropper`, `eraser`, `filter`, `flip`, `freeDrawing`, `icon`, `imageLoader`, `lasso`, `line`, `resize`, `rotation`, `shape`, `text`, `zoom`).
- `apps/image-editor/src/js/drawingMode/*`: mutually exclusive drawing mode implementations matching `component/*`.
- `apps/image-editor/src/js/command/*`: undoable command modules registered by import side effects and executed through `Invoker`.
- `apps/image-editor/src/js/extension/*`: Fabric.js object/filter extensions (`arrowLine`, `colorFilter`, `compresszone`, `cropzone`, `emboss`, `mask`, `resizezone`, `sharpen`).
- `apps/image-editor/src/js/helper/*`: focused helpers including `arrowDrawHelper.js`, `dragCloneHelper.js`, `selectionModifyHelper.js`, `shapeFilterFillHelper.js`, `shapeResizeHelper.js`, and `imagetracer.js`.
- `apps/image-editor/src/js/featureFlags/featureFlags.js`: build-time static UI feature flags (`menus`, `helpMenus`, `panels.layer`) and query helpers.
- `apps/image-editor/src/js/eventBinder.js`: shared event-map binding helper.
- `apps/image-editor/src/js/basicUtil.js`: low-level pure utility functions re-exported by `util.js`.
- `apps/image-editor/src/js/ui.js`: includeUI coordinator for DOM layout, menus, history, drag/drop/paste, and editor sizing.
- `apps/image-editor/src/js/ui/paletteManager.js`: unified floating palette manager for left toolbar and right layer panel (drag, collapse, clamping, persistence).
- `apps/image-editor/src/js/ui/overflowMenu.js`: responsive overflow collapse and dropdown proxy for help bar and submenu options bar.
- `apps/image-editor/src/js/ui/layer.js`: layer management panel UI (visibility, lock, reorder, clone, opacity, inline rename, drag sorting).
- `apps/image-editor/src/js/ui/persistenceManager.js`: `localStorage` persistence manager for active menu, palette positions/collapsed states, and tool configs.
- `apps/image-editor/src/js/ui/helpMenu.js`: help menu grouping, feature-flag filtering, and partition ordering.
- `apps/image-editor/src/js/ui/template/*`: HTML template builders for main layout, controls, and tool submenus.
- `apps/image-editor/src/css/*` and `apps/image-editor/src/svg/*`: Stylus stylesheets and SVG icon assets.

## Wrapper Layout

- `apps/react-image-editor/src/index.js`: React component wrapper, imperative ref API, and event handler prop synchronization.
- `apps/react-image-editor/tests/index.spec.js`: React wrapper lifecycle and event binding tests.
- `apps/vue-image-editor/src/ImageEditor.vue`: Vue 2 component wrapper.
- `apps/vue-image-editor/src/options.js`: Vue wrapper option merge helper.
- `apps/vue-image-editor/tests/`: Vue wrapper option merge and component lifecycle tests (`options.spec.js`, `imageEditor.spec.js`).

## Tests & Checks

- Core tests: `npm --prefix apps/image-editor test -- --runInBand` (or `cd apps/image-editor && npm test`).
- Core type tests: `npm run test:types` (or `cd apps/image-editor && npm run test:types`).
- React wrapper tests: `npm --prefix apps/react-image-editor test -- --runInBand`.
- Vue wrapper tests: `npm --prefix apps/vue-image-editor test -- --runInBand`.
- Lint check: `npm run lint`.

The build configurations have been optimized (core package `output.hashFunction` configured to `'xxhash64'`, wrapper packages migrated to Rollup) so builds run seamlessly on newer Node/OpenSSL versions without requiring `NODE_OPTIONS=--openssl-legacy-provider`.
