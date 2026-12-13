# TOAST UI Image Editor for React

> This is a React component wrapping [TOAST UI Image Editor](https://github.com/nhn/tui.image-editor).

[![npm version](https://img.shields.io/npm/v/@toast-ui/react-image-editor.svg)](https://www.npmjs.com/package/@toast-ui/react-image-editor)

## 🚩 Table of Contents

- [Install](#-install)
  - [Using npm](#using-npm)
- [Usage](#-usage)
  - [Import](#Import)
  - [Props](#props)
  - [Instance Methods](#Instance-Methods)
  - [Getting the root element](#Getting-the-root-element)
  - [Events](#events)

## 💾 Install

### Using npm

```sh
npm install --save @toast-ui/react-image-editor
```

## 📊 Usage

### Import

You can use TOAST UI Image Editor for React as an ECMAScript module or a CommonJS module. As this module does not bundle CSS files, import `tui-color-picker.css` and `tui-image-editor.css` manually.

- Using ECMAScript module

```js
import 'tui-color-picker/dist/tui-color-picker.css';
import 'tui-image-editor/dist/tui-image-editor.css';
import ImageEditor from '@toast-ui/react-image-editor';
```

- Using CommonJS module

```js
require('tui-color-picker/dist/tui-color-picker.css');
require('tui-image-editor/dist/tui-image-editor.css');
const ImageEditor = require('@toast-ui/react-image-editor');
```

### Props

[All the options of the TOAST UI Image Editor](http://nhn.github.io/tui.image-editor/latest/ImageEditor) are supported in the form of props.

```js
const myTheme = {
  // Theme object to extends default dark theme.
};

const MyComponent = () => (
  <ImageEditor
    includeUI={{
      loadImage: {
        path: 'img/sampleImage.jpg',
        name: 'SampleImage',
      },
      theme: myTheme,
      menu: ['shape', 'filter'],
      initMenu: 'filter',
      uiSize: {
        width: '1000px',
        height: '700px',
      },
      menuBarPosition: 'bottom',
    }}
    cssMaxHeight={500}
    cssMaxWidth={700}
    selectionStyle={{
      cornerSize: 20,
      rotatingPointOffset: 70,
    }}
  />
);
```

#### Theme

You can customize theme tokens by passing an override object via `includeUI.theme` (e.g., `common.*`, `menu.*`, `submenu.*`).

#### Static Helpers

Core static helpers such as `ImageEditor.localeZhCN`, `ImageEditor.FEATURE_FLAGS`, `ImageEditor.isMenuEnabled`, and `ImageEditor.getEnabledMenus` are forwarded on the `ImageEditor` component export.

### Instance Methods

For using [instance methods of TOAST UI Image Editor](https://nhn.github.io/tui.image-editor/latest/ImageEditor), create a ref via [`createRef()`](https://reactjs.org/docs/refs-and-the-dom#creating-refs) and call `getInstance()` on the wrapper component to access the underlying `ImageEditor` instance.

```js
const imageEditorOptions = {
  // sort of option properties.
};

class MyComponent extends React.Component {
  editorRef = React.createRef();

  handleClickButton = () => {
    const editorInstance = this.editorRef.current.getInstance();

    editorInstance.flipX();
  };

  render() {
    return (
      <>
        <ImageEditor ref={this.editorRef} {...imageEditorOptions} />
        <button onClick={this.handleClickButton}>Flip image by X Axis!</button>
      </>
    );
  }
}
```

### Getting the root element

An instance of the wrapper component also provides a handy method for getting the root element. If you want to manipulate the root element directly, you can call `getRootElement` to get the element.

```js
class MyComponent extends React.Component {
  editorRef = React.createRef();

  handleClickButton = () => {
    this.editorRef.current.getRootElement().classList.add('image-editor-root');
  };

  render() {
    return (
      <>
        <ImageEditor ref={this.editorRef} {...imageEditorOptions} />
        <button onClick={this.handleClickButton}>Click!</button>
      </>
    );
  }
}
```

### Events

[All the events of TOAST UI Image Editor](https://nhn.github.io/tui.image-editor/latest/ImageEditor#event:addText) are supported in the form of `on[EventName]` props. The first letter of each event name should be capitalized. For example, for using `mousedown` event you can use `onMousedown` prop like the example below.

```js
class MyComponent extends React.Component {
  handleMousedown = () => {
    console.log('Mouse button is downed!');
  };

  render() {
    return <ImageEditor onMousedown={this.handleMousedown} />;
  }
}
```
