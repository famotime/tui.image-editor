<template>
  <div ref="tuiImageEditor" style="width: 100%; height: 100%"></div>
</template>
<script>
import ImageEditor from 'tui-image-editor';
import { buildEditorOptions, editorDefaultOptions } from './options';

export default {
  name: 'TuiImageEditor',
  props: {
    includeUi: {
      type: Boolean,
      default: true,
    },
    options: {
      type: Object,
      default() {
        return editorDefaultOptions;
      },
    },
  },
  watch: {
    $listeners() {
      this.syncEventListeners();
    },
  },
  mounted() {
    const options = buildEditorOptions(this.includeUi, this.options);
    this._boundListeners = {};
    this.editorInstance = new ImageEditor(this.$refs.tuiImageEditor, options);
    this.syncEventListeners();

    if (typeof ResizeObserver !== 'undefined' && this.$refs.tuiImageEditor) {
      this._resizeTimer = null;
      this._resizeObserver = new ResizeObserver(() => {
        if (this._resizeTimer) {
          clearTimeout(this._resizeTimer);
        }
        this._resizeTimer = setTimeout(() => {
          this._resizeTimer = null;
          if (
            this.editorInstance &&
            this.editorInstance.ui &&
            typeof this.editorInstance.ui.resizeEditor === 'function'
          ) {
            this.editorInstance.ui.resizeEditor();
          }
        }, 80);
      });
      this._resizeObserver.observe(this.$refs.tuiImageEditor);
    }
  },
  destroyed() {
    if (this._resizeTimer) {
      clearTimeout(this._resizeTimer);
      this._resizeTimer = null;
    }
    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = null;
    }
    this.removeEventListeners();
    if (this.editorInstance) {
      this.editorInstance.destroy();
      this.editorInstance = null;
    }
  },
  methods: {
    addEventListener() {
      this.syncEventListeners();
    },
    syncEventListeners() {
      if (!this.editorInstance) {
        return;
      }
      const listeners = this.$listeners || {};

      Object.keys(this._boundListeners || {}).forEach((eventName) => {
        if (!Object.prototype.hasOwnProperty.call(listeners, eventName)) {
          this.editorInstance.off(eventName, this._boundListeners[eventName]);
          delete this._boundListeners[eventName];
        }
      });

      Object.keys(listeners).forEach((eventName) => {
        if (!this._boundListeners[eventName]) {
          const handler = (...args) => this.$emit(eventName, ...args);
          this._boundListeners[eventName] = handler;
          this.editorInstance.on(eventName, handler);
        }
      });
    },
    removeEventListeners() {
      if (!this.editorInstance || !this._boundListeners) {
        return;
      }
      Object.keys(this._boundListeners).forEach((eventName) => {
        this.editorInstance.off(eventName, this._boundListeners[eventName]);
      });
      this._boundListeners = {};
    },
    getInstance() {
      return this.editorInstance;
    },
    getRootElement() {
      return this.$refs.tuiImageEditor;
    },
    invoke(methodName, ...args) {
      let result = null;
      if (!this.editorInstance) {
        return result;
      }
      if (this.editorInstance[methodName]) {
        result = this.editorInstance[methodName](...args);
      } else if (methodName.indexOf('.') > -1) {
        const func = this.getMethod(this.editorInstance, methodName);

        if (typeof func === 'function') {
          result = func(...args);
        }
      }

      return result;
    },
    getMethod(instance, methodName) {
      const { first, rest } = this.parseDotMethodName(methodName);
      const isInstance = instance.constructor.name !== 'Object';
      const type = typeof instance[first];
      let obj;

      if (isInstance && type === 'function') {
        obj = instance[first].bind(instance);
      } else {
        obj = instance[first];
      }

      if (rest.length > 0) {
        return this.getMethod(obj, rest);
      }

      return obj;
    },
    parseDotMethodName(methodName) {
      const firstDotIdx = methodName.indexOf('.');
      let firstMethodName = methodName;
      let restMethodName = '';

      if (firstDotIdx > -1) {
        firstMethodName = methodName.substring(0, firstDotIdx);
        restMethodName = methodName.substring(firstDotIdx + 1, methodName.length);
      }

      return {
        first: firstMethodName,
        rest: restMethodName,
      };
    },
  },
};
</script>
