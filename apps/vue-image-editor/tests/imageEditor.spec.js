import fs from 'fs';
import path from 'path';
import vm from 'vm';
import Vue from 'vue';
import { parseComponent, compileToFunctions } from 'vue-template-compiler';
import { transformSync } from '@babel/core';

// virtual: true 确保未预先构建核心包 dist 时也可独立运行单测
jest.mock(
  'tui-image-editor',
  () => {
    return jest.fn().mockImplementation(() => {
      const handlers = {};

      return {
        on: jest.fn((event, fn) => {
          handlers[event] = fn;
        }),
        off: jest.fn((event, fn) => {
          if (handlers[event] === fn) {
            delete handlers[event];
          }
        }),
        destroy: jest.fn(),
        flipX: jest.fn(() => 'flipped'),
        ui: {
          submenu: jest.fn(() => 'submenu-res'),
        },
        _handlers: handlers,
      };
    });
  },
  { virtual: true }
);

function loadVueImageEditorComponent() {
  const sfcPath = path.resolve(__dirname, '../src/ImageEditor.vue');
  const sfcSource = fs.readFileSync(sfcPath, 'utf8');
  const parsed = parseComponent(sfcSource);
  const compiled = transformSync(parsed.script.content, {
    filename: sfcPath,
    presets: ['@babel/preset-env'],
    plugins: ['@babel/plugin-transform-modules-commonjs'],
  });

  const mod = { exports: {} };
  const fn = vm.runInThisContext(
    `(function(exports, require, module, __filename, __dirname) { ${compiled.code} })`
  );
  const localRequire = (id) => {
    if (id === './options') {
      return require('../src/options');
    }

    return require(id);
  };
  fn(mod.exports, localRequire, mod, sfcPath, path.dirname(sfcPath));

  const component = mod.exports.default;
  const renderFns = compileToFunctions(parsed.template.content);
  component.render = renderFns.render;
  component.staticRenderFns = renderFns.staticRenderFns;

  return component;
}

describe('ImageEditor.vue', () => {
  const TuiImageEditor = require('tui-image-editor');
  const ImageEditorComponent = loadVueImageEditorComponent();

  beforeEach(() => {
    TuiImageEditor.mockClear();
  });

  it('exposes getInstance, getRootElement, invoke and syncs dynamic $listeners', async () => {
    const onObjectMoved = jest.fn();
    const onMousedown = jest.fn();

    const Parent = Vue.extend({
      components: { TuiImageEditor: ImageEditorComponent },
      data() {
        return {
          bindMoved: true,
          bindMousedown: false,
        };
      },
      render(h) {
        const on = {};
        if (this.bindMoved) {
          on.objectMoved = onObjectMoved;
        }
        if (this.bindMousedown) {
          on.mousedown = onMousedown;
        }

        return h('tui-image-editor', {
          ref: 'editor',
          props: { includeUi: false, options: { cssMaxWidth: 500 } },
          on,
        });
      },
    });

    const host = document.createElement('div');
    const vmParent = new Parent().$mount(host);
    const wrapper = vmParent.$refs.editor;
    const editorInstance = wrapper.getInstance();

    expect(editorInstance).toBe(TuiImageEditor.mock.results[0].value);
    expect(wrapper.getRootElement()).toBeInstanceOf(HTMLElement);
    expect(wrapper.invoke('flipX')).toBe('flipped');
    expect(wrapper.invoke('ui.submenu')).toBe('submenu-res');
    expect(editorInstance.on).toHaveBeenCalledWith('objectMoved', expect.any(Function));

    editorInstance._handlers.objectMoved({ left: 10 });
    expect(onObjectMoved).toHaveBeenCalledWith({ left: 10 });

    vmParent.bindMoved = false;
    vmParent.bindMousedown = true;
    await vmParent.$nextTick();

    expect(editorInstance.off).toHaveBeenCalledWith('objectMoved', expect.any(Function));
    expect(editorInstance.on).toHaveBeenCalledWith('mousedown', expect.any(Function));

    editorInstance._handlers.mousedown({ x: 20 });
    expect(onMousedown).toHaveBeenCalledWith({ x: 20 });

    vmParent.$destroy();
    expect(editorInstance.off).toHaveBeenCalledWith('mousedown', expect.any(Function));
    expect(editorInstance.destroy).toHaveBeenCalledTimes(1);
    expect(wrapper.getInstance()).toBeNull();
    expect(wrapper.invoke('flipX')).toBeNull();
  });
});
