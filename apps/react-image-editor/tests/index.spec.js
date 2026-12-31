import React, { StrictMode } from 'react';
import { render } from '@testing-library/react';
import ImageEditor from '../src/index';
import TuiImageEditor from 'tui-image-editor';

// Mock tui-image-editor（virtual: true 确保未预先构建核心包 dist 时也可独立运行单测）
jest.mock(
  'tui-image-editor',
  () => {
    const MockImageEditor = jest.fn().mockImplementation(() => {
      return {
        on: jest.fn(),
        off: jest.fn(),
        destroy: jest.fn(),
      };
    });
    MockImageEditor.localeZhCN = { Crop: '裁剪' };
    MockImageEditor.FEATURE_FLAGS = { menus: {}, helpMenus: {}, panels: {} };
    MockImageEditor.isMenuEnabled = jest.fn(() => true);
    MockImageEditor.getEnabledMenus = jest.fn(() => ['crop']);

    return MockImageEditor;
  },
  { virtual: true }
);

describe('ImageEditor Component', () => {
  beforeEach(() => {
    TuiImageEditor.mockClear();
  });

  it('properly cleans up and re-instantiates in React 18 Strict Mode', () => {
    const { unmount } = render(
      <StrictMode>
        <ImageEditor
          includeUI={{
            loadImage: {
              path: 'dummy',
              name: 'SampleImage',
            },
            initMenu: 'filter',
            menuBarPosition: 'bottom',
          }}
          cssMaxHeight={500}
          cssMaxWidth={700}
        />
      </StrictMode>
    );

    // Should instantiate exactly twice due to React 18 Strict Mode double mounting
    expect(TuiImageEditor).toHaveBeenCalledTimes(2);

    unmount();

    // Check if destroy was called
    const firstInstance = TuiImageEditor.mock.results[0].value;
    const secondInstance = TuiImageEditor.mock.results[1].value;
    expect(firstInstance.destroy).toHaveBeenCalledTimes(1);
    expect(secondInstance.destroy).toHaveBeenCalledTimes(1);
  });

  it('binds and unbinds events based on props', () => {
    const onMousedown = jest.fn();
    const onObjectMoved = jest.fn();

    const { rerender } = render(
      <ImageEditor
        onMousedown={onMousedown}
        onObjectMoved={onObjectMoved}
      />
    );

    const mockInstance = TuiImageEditor.mock.results[0].value;
    
    expect(mockInstance.on).toHaveBeenCalledWith('mousedown', onMousedown);
    expect(mockInstance.on).toHaveBeenCalledWith('objectMoved', onObjectMoved);

    // Rerender with different props
    const newOnObjectMoved = jest.fn();
    rerender(
      <ImageEditor
        onMousedown={onMousedown}
        onObjectMoved={newOnObjectMoved}
      />
    );

    // objectMoved should be unbound and bound again
    expect(mockInstance.off).toHaveBeenCalledWith('objectMoved', onObjectMoved);
    expect(mockInstance.on).toHaveBeenCalledWith('objectMoved', newOnObjectMoved);
    
    // mousedown should not be unbound/rebound as it did not change
    expect(mockInstance.off).not.toHaveBeenCalledWith('mousedown', onMousedown);
  });

  it('unbinds an event when its handler prop is removed', () => {
    const onMousedown = jest.fn();
    const onObjectMoved = jest.fn();

    const { rerender } = render(
      <ImageEditor onMousedown={onMousedown} onObjectMoved={onObjectMoved} />
    );

    const mockInstance = TuiImageEditor.mock.results[0].value;
    mockInstance.off.mockClear();
    mockInstance.on.mockClear();

    rerender(<ImageEditor onMousedown={onMousedown} />);

    expect(mockInstance.off).toHaveBeenCalledWith('objectMoved', onObjectMoved);
    expect(mockInstance.on).not.toHaveBeenCalledWith('objectMoved', onObjectMoved);
    expect(mockInstance.off).not.toHaveBeenCalledWith('mousedown', onMousedown);
  });

  it('does not treat selectionStyle as an event handler prop', () => {
    const selectionStyle = { cornerSize: 20 };

    render(<ImageEditor selectionStyle={selectionStyle} />);

    const mockInstance = TuiImageEditor.mock.results[0].value;
    expect(mockInstance.on).not.toHaveBeenCalledWith('lectionStyle', selectionStyle);
    expect(TuiImageEditor).toHaveBeenCalledWith(expect.any(HTMLElement), { selectionStyle });
  });

  it('forwards core static helpers and exposes ref methods', () => {
    const ref = React.createRef();
    render(<ImageEditor ref={ref} />);

    expect(ImageEditor.localeZhCN).toBe(TuiImageEditor.localeZhCN);
    expect(ImageEditor.FEATURE_FLAGS).toBe(TuiImageEditor.FEATURE_FLAGS);
    expect(ImageEditor.isMenuEnabled).toBe(TuiImageEditor.isMenuEnabled);
    expect(ImageEditor.getEnabledMenus).toBe(TuiImageEditor.getEnabledMenus);
    expect(ref.current.getInstance()).toBe(TuiImageEditor.mock.results[0].value);
    expect(ref.current.getRootElement()).toBeInstanceOf(HTMLElement);
  });

  it('applies DOM props (className, style, id) to root div without leaking into editor options', () => {
    const { container } = render(
      <ImageEditor
        id="editor-host"
        className="custom-editor"
        style={{ height: '600px' }}
        cssMaxWidth={800}
      />
    );

    const root = container.firstChild;
    expect(root.id).toBe('editor-host');
    expect(root.className).toBe('custom-editor');
    expect(root.style.height).toBe('600px');
    expect(TuiImageEditor).toHaveBeenCalledWith(expect.any(HTMLElement), { cssMaxWidth: 800 });
  });
});
