// Type definitions for TOAST UI Image Editor v4.0.0
// TypeScript Version: 3.2.2

declare namespace tuiImageEditor {
  type AngleType = number;

  interface IThemeConfig {
    'common.bi.image'?: string;
    'common.bisize.width'?: string;
    'common.bisize.height'?: string;
    'common.backgroundImage'?: string;
    'common.backgroundColor'?: string;
    'common.border'?: string;
    'header.backgroundImage'?: string;
    'header.backgroundColor'?: string;
    'header.border'?: string;
    'loadButton.backgroundColor'?: string;
    'loadButton.border'?: string;
    'loadButton.color'?: string;
    'loadButton.fontFamily'?: string;
    'loadButton.fontSize'?: string;
    'downloadButton.backgroundColor'?: string;
    'downloadButton.border'?: string;
    'downloadButton.color'?: string;
    'downloadButton.fontFamily'?: string;
    'downloadButton.fontSize'?: string;
    'menu.normalIcon.path'?: string;
    'menu.normalIcon.name'?: string;
    'menu.normalIcon.color'?: string;
    'menu.activeIcon.path'?: string;
    'menu.activeIcon.name'?: string;
    'menu.activeIcon.color'?: string;
    'menu.disabledIcon.path'?: string;
    'menu.disabledIcon.name'?: string;
    'menu.disabledIcon.color'?: string;
    'menu.hoverIcon.path'?: string;
    'menu.hoverIcon.name'?: string;
    'menu.hoverIcon.color'?: string;
    'menu.iconSize.width'?: string;
    'menu.iconSize.height'?: string;
    'submenu.backgroundColor'?: string;
    'submenu.partition.color'?: string;
    'submenu.normalIcon.path'?: string;
    'submenu.normalIcon.name'?: string;
    'submenu.normalIcon.color'?: string;
    'submenu.activeIcon.path'?: string;
    'submenu.activeIcon.name'?: string;
    'submenu.activeIcon.color'?: string;
    'submenu.iconSize.width'?: string;
    'submenu.iconSize.height'?: string;
    'submenu.normalLabel.color'?: string;
    'submenu.normalLabel.fontWeight'?: string;
    'submenu.activeLabel.color'?: string;
    'submenu.activeLabel.fontWeight'?: string;
    'checkbox.border'?: string;
    'checkbox.backgroundColor'?: string;
    'range.pointer.color'?: string;
    'range.bar.color'?: string;
    'range.subbar.color'?: string;
    'range.disabledPointer.color'?: string;
    'range.disabledBar.color'?: string;
    'range.disabledSubbar.color'?: string;
    'range.value.color'?: string;
    'range.value.fontWeight'?: string;
    'range.value.fontSize'?: string;
    'range.value.border'?: string;
    'range.value.backgroundColor'?: string;
    'range.title.color'?: string;
    'range.title.fontWeight'?: string;
    'colorpicker.button.border'?: string;
    'colorpicker.title.color'?: string;
  }

  interface IIconInfo {
    [propName: string]: string;
  }

  interface IIconOptions {
    fill?: string;
    left?: number;
    top?: number;
  }

  interface IShapeFillOption {
    type: 'color' | 'filter' | string;
    color?: string;
    filter?: IFilterOptions[];
  }

  interface IShapeOptions {
    fill?: string | IShapeFillOption;
    stroke?: string;
    strokeWidth?: number;
    width?: number;
    height?: number;
    rx?: number;
    ry?: number;
    left?: number;
    top?: number;
    isRegular?: boolean;
  }

  interface IGenerateTextOptions {
    styles?: ITextStyleConfig;
    position?: {
      x: number;
      y: number;
    };
  }

  type IFilterOptions =
    | { blur: number }
    | { brightness: number }
    | { noise: number }
    | { blocksize: number }
    | { color: string; distance: number; useAlpha?: boolean }
    | { mode: string; color: string; alpha?: number }
    | { maskObjId: number };

  interface ITextStyleConfig {
    fill?: string;
    fontFamily?: string;
    fontSize?: number;
    fontStyle?: string;
    fontWeight?: string;
    textAlign?: string;
    textDecoration?: string;
  }

  interface IRectConfig {
    left: number;
    top: number;
    width: number;
    height: number;
  }

  interface ICanvasSize {
    width: number;
    height: number;
  }

  interface IBrushOptions {
    width: number;
    color: string;
  }

  interface IPositionConfig {
    x: number;
    y: number;
    originX: string;
    originY: string;
  }

  interface IToDataURLOptions {
    format?: string;
    quality?: number;
    multiplier?: number;
    left?: number;
    top?: number;
    width?: number;
    height?: number;
  }

  interface IGraphicObjectProps {
    id?: number;
    type?: string;
    text?: string;
    left?: string | number;
    top?: string | number;
    width?: string | number;
    height?: string | number;
    fill?: string;
    stroke?: string;
    strokeWidth?: string | number;
    fontFamily?: string;
    fontSize?: number;
    fontStyle?: string;
    fontWeight?: string;
    textAlign?: string;
    textDecoration?: string;
    opacity?: number;
    [propName: string]: number | string | boolean | undefined;
  }

  interface IIncludeUIOptions {
    loadImage?: {
      path: string;
      name: string;
    };
    theme?: IThemeConfig;
    locale?: Record<string, string>;
    menu?: string[];
    initMenu?: string;
    uiSize?: {
      width: string;
      height: string;
    };
    menuBarPosition?: string;
    usageStatistics?: boolean;
    persistence?:
      | boolean
      | {
          enable?: boolean;
          storageKey?: string;
        };
  }

  interface ISelectionStyleConfig {
    cornerStyle?: string;
    cornerSize?: number;
    cornerColor?: string;
    cornerStrokeColor?: string;
    transparentCorners?: boolean;
    lineWidth?: number;
    borderColor?: string;
    rotatingPointOffset?: number;
  }

  interface IObjectProps {
    // icon, shape
    fill: string;
    height: number;
    id: number;
    left: number;
    opacity: number;
    stroke: string | null;
    strokeWidth: number | null;
    top: number;
    type: string;
    width: number;
  }

  interface ITextObjectProps extends IObjectProps {
    fontFamily: string;
    fontSize: string;
    fontStyle: string;
    text: string;
    textAlign: string;
    textDecoration: string;
  }

  interface IFilterResolveObject {
    type: string;
    action: string;
  }

  interface ICropResolveObject {
    oldWidth: number;
    oldHeight: number;
    newWidth: number;
    newHeight: number;
  }

  interface IFlipXYResolveObject {
    flipX: boolean;
    flipY: boolean;
    angle: AngleType;
  }

  interface IOptions {
    includeUI?: IIncludeUIOptions;
    cssMaxWidth?: number;
    cssMaxHeight?: number;
    usageStatistics?: boolean;
    selectionStyle?: ISelectionStyleConfig;
    applyCropSelectionStyle?: boolean;
    applyGroupSelectionStyle?: boolean;
  }

  interface IUIDimension {
    height?: string;
    width?: string;
  }

  interface IImageDimension {
    oldHeight?: number;
    oldWidth?: number;
    newHeight?: number;
    newWidth?: number;
  }

  interface IEditorSize {
    uiSize?: IUIDimension;
    imageSize?: IImageDimension;
  }

  interface UI {
    resizeEditor(dimension?: IEditorSize): void;
  }

  interface IFeatureFlagsConfig {
    menus: Record<string, boolean>;
    helpMenus: Record<string, boolean>;
    panels: {
      layer: boolean;
      [key: string]: boolean;
    };
  }

  class ImageEditor {
    public static localeZhCN: Record<string, string>;
    public static FEATURE_FLAGS: IFeatureFlagsConfig;
    public static isMenuEnabled(menuName: string, flags?: IFeatureFlagsConfig): boolean;
    public static isMenuDisabled(menuName: string, flags?: IFeatureFlagsConfig): boolean;
    public static isHelpMenuEnabled(menuName: string, flags?: IFeatureFlagsConfig): boolean;
    public static isHelpMenuDisabled(menuName: string, flags?: IFeatureFlagsConfig): boolean;
    public static isPanelEnabled(panelName: string, flags?: IFeatureFlagsConfig): boolean;
    public static isPanelDisabled(panelName: string, flags?: IFeatureFlagsConfig): boolean;
    public static getEnabledMenus(
      candidateMenus?: string[],
      flags?: IFeatureFlagsConfig
    ): string[];
    constructor(wrapper: string | Element, options: IOptions);
    public ui: UI;

    public addIcon(type: string, options?: IIconOptions): Promise<IObjectProps>;
    public addImageObject(imgUrl: string): Promise<IObjectProps>;
    public addShape(type: string, options?: IShapeOptions): Promise<IObjectProps>;
    public addText(text: string, options?: IGenerateTextOptions): Promise<ITextObjectProps>;
    public applyFilter(
      type: string,
      options?: IFilterOptions,
      isSilent?: boolean
    ): Promise<IFilterResolveObject>;
    public changeCursor(cursorType: string): void;
    public changeIconColor(id: number, color: string): Promise<void>;
    public changeSelectableAll(selectable: boolean): void;
    public changeShape(id: number, options?: IShapeOptions, isSilent?: boolean): Promise<void>;
    public changeText(id: number, text?: string): Promise<void>;
    public changeTextStyle(
      id: number,
      styleObj: ITextStyleConfig,
      isSilent?: boolean
    ): Promise<void>;
    public clearObjects(): Promise<void>;
    public clearRedoStack(): void;
    public clearUndoStack(): void;
    public crop(rect: IRectConfig): Promise<ICropResolveObject>;
    public getCropTargetObject(): any;
    public deactivateAll(): void;
    public destroy(): void;
    public discardSelection(): void;
    public execute(commandName: string, ...args: any[]): Promise<any>;
    public executeSilent(commandName: string, ...args: any[]): Promise<any>;
    public flipX(): Promise<IFlipXYResolveObject>;
    public flipY(): Promise<IFlipXYResolveObject>;
    public getCanvasSize(): ICanvasSize;
    public getCropzoneRect(): IRectConfig;
    public getDrawingMode(): string;
    public getImageName(): string;
    public getObject(id: number | string): any;
    public getObjectPosition(
      id: number,
      originX: string,
      originY: string
    ): { x: number; y: number } | null;
    public getObjectProperties(
      id: number,
      keys: string | string[] | IGraphicObjectProps
    ): IGraphicObjectProps;
    public hasFilter(type: string): boolean;
    public hideAllObjects(): void;
    public showAllObjects(): void;
    public toggleAllObjectsVisibility(): boolean;
    public isEmptyRedoStack(): boolean;
    public isEmptyUndoStack(): boolean;
    public loadImageFromFile(imgFile: File, imageName?: string): Promise<ICropResolveObject>;
    public loadImageFromURL(url: string, imageName?: string): Promise<ICropResolveObject>;
    public loadImageLayers(
      layerItems: Array<{
        url: string;
        name?: string;
        left?: number;
        top?: number;
        scaleX?: number;
        scaleY?: number;
        angle?: number;
        originX?: string;
        originY?: string;
        isBaseLayer?: boolean;
        sourceAssetPath?: string;
      }>,
      options?: {
        artboardWidth?: number;
        artboardHeight?: number;
        reset?: boolean;
      }
    ): Promise<{
      loadedCount: number;
      failedItems: Array<{ index: number; url: string; name: string; error: any }>;
      width: number;
      height: number;
      objects: any[];
    }>;
    public redo(iterationCount?: number): Promise<any>;
    public registerIcons(infos: IIconInfo): void;
    public removeActiveObject(): void;
    public removeFilter(type?: string): Promise<IFilterResolveObject>;
    public removeObject(id: number): Promise<void>;
    public resetFlip(): Promise<IFlipXYResolveObject>;
    public resizeCanvasDimension(dimension: ICanvasSize): Promise<void>;
    public rotate(angle: AngleType, isSilent?: boolean): Promise<AngleType>;
    public setAngle(angle: AngleType, isSilent?: boolean): Promise<AngleType>;
    public setBrush(option: IBrushOptions): void;
    public setCropzoneRect(mode?: number): void;
    public setDrawingIcon(type: string, iconColor?: string): void;
    public setDrawingShape(type: string, options?: IShapeOptions): void;
    public setObjectPosition(id: number, posInfo?: IPositionConfig): Promise<void>;
    public setObjectProperties(id: number, keyValue?: IGraphicObjectProps): Promise<void>;
    public setObjectPropertiesQuietly(id: number, keyValue?: IGraphicObjectProps): void;
    public startDrawingMode(mode: string, option?: { width?: number; color?: string }): boolean;
    public stopDrawingMode(): void;
    public toDataURL(options?: IToDataURLOptions): string;
    public resize(dimensions: ICanvasSize): Promise<void>;
    public compress(options?: { quality?: number; format?: string }): Promise<any>;
    public fitCanvasToLayers(): Promise<ICanvasSize>;
    public stitchLayers(options?: {
      direction?: 'horizontal' | 'vertical';
      gap?: number;
      normalize?: 'none' | 'matchFirst' | 'matchMin' | 'matchMax' | 'cropToMin';
      crossAlign?: 'start' | 'center' | 'end';
      fitArtboard?: boolean;
      targetIds?: Array<string | number> | null;
    }): Promise<ICanvasSize>;
    public trimOverlapLayers(options?: {
      axis?: 'horizontal' | 'vertical' | null;
      targetIds?: Array<string | number> | null;
      fitArtboard?: boolean;
    }): Promise<{
      trimmed: boolean;
      status?: string;
      axis?: 'horizontal' | 'vertical' | null;
      targetSize?: number;
      width?: number;
      height?: number;
    }>;
    public alignLayers(
      alignType:
        | 'left'
        | 'centerX'
        | 'right'
        | 'top'
        | 'centerY'
        | 'bottom'
        | 'distributeH'
        | 'distributeV',
      targetIds?: Array<string | number> | null
    ): Promise<void>;
    public zoom(options: { x: number; y: number; zoomLevel?: number }): void;
    public resetZoom(): void;
    public undo(iterationCount?: number): Promise<any>;
    public on(eventName: string, handler: (...args: any[]) => void): void;
    public off(eventName: string, handler?: (...args: any[]) => void): void;
    public clearPersistentConfig(): void;
    public getPersistentConfig(): Record<string, any>;
  }
}

declare module 'tui-image-editor' {
  export = tuiImageEditor.ImageEditor;
}
