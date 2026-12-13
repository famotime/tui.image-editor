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
  },
  destroyed() {
    this.removeEventListeners();
    this.editorInstance.destroy();
    this.editorInstance = null;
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
