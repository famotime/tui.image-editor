import { fabric } from 'fabric';
import extend from 'tui-code-snippet/object/extend';
import Imagetracer from '@/helper/imagetracer';
import { attachArrowListeners } from '@/helper/arrowDrawHelper';
import { isManageableLayerObject } from '@/helper/artboardClipHelper';
import {
  computeTrimOverlapPlan,
  getSelectedImageLayers,
  getStitchableImageLayers,
  resolveArrangeTargets,
} from '@/helper/stitchHelper';
import {
  isSupportFileApi,
  base64ToBlob,
  toInteger,
  isEmptyCropzone,
  includes,
  getFillTypeFromOption,
} from '@/util';

import {
  eventNames,
  historyNames,
  commandNames,
  drawingModes,
  drawingMenuNames,
  zoomModes,
  componentNames,
} from '@/consts';

export default {
  /**
   * Get ui actions
   * @returns {Object} actions for ui
   * @private
   */
  getActions() {
    return {
      main: this._mainAction(),
      shape: this._shapeAction(),
      crop: this._cropAction(),
      resize: this._resizeAction(),
      compress: this._compressAction(),
      flip: this._flipAction(),
      rotate: this._rotateAction(),
      stitch: this._stitchAction(),
      text: this._textAction(),
      mask: this._maskAction(),
      draw: this._drawAction(),
      icon: this._iconAction(),
      filter: this._filterAction(),
      history: this._historyAction(),
      mosaic: this._mosaicAction(),
      annotation: this._annotationAction(),
      lasso: this._lassoAction(),
      eraser: this._eraserAction(),
      layer: this._layerAction(),
    };
  },

  /**
   * Main Action
   * @returns {Object} actions for ui main
   * @private
   */
  _mainAction() {
    const exitCropOnAction = () => {
      if (this.ui.submenu === 'crop') {
        this.stopDrawingMode();
        this.ui.changeMenu('crop');
      }
    };
    const setAngleRangeBarOnAction = (angle) => {
      if (this.ui.submenu === 'rotate') {
        this.ui.rotate.setRangeBarAngle('setAngle', angle);
      }
    };
    const setFilterStateRangeBarOnAction = (filterOptions) => {
      if (this.ui.submenu === 'filter') {
        this.ui.filter.setFilterState(filterOptions);
      }
    };
    const onEndUndoRedo = (result) => {
      setAngleRangeBarOnAction(result);
      setFilterStateRangeBarOnAction(result);
      if (this.ui && this.ui.resizeEditor) {
        this.ui.resizeEditor();
      }
      if (this.ui && this.ui.layer) {
        this.ui.layer.refresh();
      }
      if (this.ui && this.ui.submenu === 'stitch' && this.ui.stitch) {
        this.ui.stitch.syncState();
      }

      return result;
    };

    const toggleHandMode = () => {
      const zoomMode = this._graphics.getZoomMode();

      if (zoomMode !== zoomModes.HAND) {
        this._graphics.startHandMode();
      } else {
        this._graphics.endHandMode();
      }
    };
    const initFilterState = () => {
      if (this.ui.filter) {
        this.ui.filter.initFilterCheckBoxState();
      }
    };

    return extend(
      {
        adjustCanvasDimension: () => {
          if (this.getDrawingMode() === drawingModes.RESIZE) {
            this._graphics.adjustCanvasDimensionBase();

            return;
          }
          if (this._graphics.getZoomLevel() === 1.0) {
            this._graphics.adjustCanvasDimension();
          }
        },
        initLoadImage: (imagePath, imageName) =>
          this.loadImageFromURL(imagePath, imageName).then((sizeValue) => {
            exitCropOnAction();
            this.ui.initializeImgUrl = imagePath;
            this.ui.resizeEditor({ imageSize: sizeValue });
            this.clearUndoStack();
            this._invoker.fire(eventNames.EXECUTE_COMMAND, historyNames.LOAD_IMAGE);
          }),
        undo: () => {
          if (!this.isEmptyUndoStack()) {
            exitCropOnAction();
            this.deactivateAll();
            this.undo().then(onEndUndoRedo);
          }
        },
        redo: () => {
          if (!this.isEmptyRedoStack()) {
            exitCropOnAction();
            this.deactivateAll();
            this.redo().then(onEndUndoRedo);
          }
        },
        reset: () => {
          if (!this.ui.initializeImgUrl) {
            return Promise.resolve();
          }
          exitCropOnAction();

          return this.loadImageFromURL(this.ui.initializeImgUrl, 'resetImage').then((sizeValue) => {
            exitCropOnAction();
            initFilterState();
            this.ui.resizeEditor({ imageSize: sizeValue });
            if (this.ui && this.ui.layer) {
              this.ui.layer.refresh();
            }
          });
        },
        delete: () => {
          this.ui.changeHelpButtonEnabled('delete', false);
          exitCropOnAction();
          this.removeActiveObject();
          this.activeObjectId = null;
        },
        deleteAll: () => {
          exitCropOnAction();
          this.clearObjects();
          this.ui.changeHelpButtonEnabled('delete', false);
          this.ui.changeHelpButtonEnabled('deleteAll', false);
        },
        load: (file) => {
          if (!isSupportFileApi()) {
            alert('This browser does not support file-api');

            return Promise.reject(new Error('File API not supported'));
          }

          const prevUrl = this.ui.initializeImgUrl;
          const nextUrl = URL.createObjectURL(file);

          return this.loadImageFromFile(file)
            .then((sizeValue) => {
              if (prevUrl && typeof prevUrl === 'string' && prevUrl.indexOf('blob:') === 0) {
                URL.revokeObjectURL(prevUrl);
              }
              this.ui.initializeImgUrl = nextUrl;
              exitCropOnAction();
              initFilterState();
              this.clearUndoStack();
              this.ui.activeMenuEvent();
              this.ui.resizeEditor({ imageSize: sizeValue });
              this.ui.changeViewOriginalStatus(false);
              this._clearHistory();
              if (this.ui && this.ui.layer) {
                this.ui.layer.refresh();
              }
              this._invoker.fire(eventNames.EXECUTE_COMMAND, historyNames.LOAD_IMAGE);
            })
            ['catch']((message) => {
              if (nextUrl && typeof nextUrl === 'string' && nextUrl.indexOf('blob:') === 0) {
                URL.revokeObjectURL(nextUrl);
              }

              return Promise.reject(message);
            });
        },
        addImage: (file) => {
          if (!isSupportFileApi()) {
            alert('This browser does not support file-api');

            return Promise.reject(new Error('File API not supported'));
          }

          const imgUrl = URL.createObjectURL(file);

          return this.addImageObject(imgUrl)
            .then((objectProps) => {
              URL.revokeObjectURL(imgUrl);
              const obj = this._graphics ? this._graphics.getObject(objectProps.id) : null;
              if (obj && file.name) {
                obj.layerName = file.name;
              }
              if (this.ui && this.ui.activeMenuEvent) {
                this.ui.activeMenuEvent();
              }
              if (this.ui && this.ui.layer) {
                this.ui.layer.refresh();
              }

              return objectProps;
            })
            ['catch']((message) => {
              URL.revokeObjectURL(imgUrl);

              return Promise.reject(message);
            });
        },
        viewOriginal: () => {
          const isVisible = this.toggleAllObjectsVisibility();
          this.ui.changeViewOriginalStatus(!isVisible);
        },
        download: () => {
          const dataURL = this.toDataURL();
          let imageName = this.getImageName() || 'image';
          let blob, type;

          if (isSupportFileApi()) {
            blob = base64ToBlob(dataURL);
            type = (blob.type && blob.type.split('/')[1]) || 'png';
            if (imageName.split('.').pop() !== type) {
              imageName += `.${type}`;
            }
            if (window.saveAs) {
              saveAs(blob, imageName); // eslint-disable-line

              return;
            }
            if (
              typeof URL !== 'undefined' &&
              URL.createObjectURL &&
              typeof document !== 'undefined'
            ) {
              const link = document.createElement('a');
              const objectUrl = URL.createObjectURL(blob);
              link.href = objectUrl;
              link.download = imageName;
              document.body.appendChild(link);
              link.click();
              document.body.removeChild(link);
              setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);

              return;
            }
          }
          const w = window.open();
          if (w && w.document && w.document.body) {
            w.document.body.innerHTML = `<img src='${dataURL}'>`;
          }
        },
        history: (event) => {
          this.ui.toggleHistoryMenu(event);
        },
        zoomIn: () => {
          this._graphics.zoomIn();
        },
        zoomOut: () => {
          this._graphics.zoomOut();
        },
        zoomReset: () => {
          this.ui.offZoomInButtonStatus();
          this.ui.changeHandButtonStatus(false);
          this.deactivateAll();
          this._graphics.resetZoom();
          this.ui.resizeEditor();
        },
        hand: () => {
          this.ui.offZoomInButtonStatus();
          this.ui.toggleZoomButtonStatus('hand');
          this.deactivateAll();
          toggleHandMode();
        },
      },
      this._commonAction()
    );
  },

  /**
   * Icon Action
   * @returns {Object} actions for ui icon
   * @private
   */
  _iconAction() {
    return extend(
      {
        changeColor: (color) => {
          if (this.activeObjectId) {
            this.changeIconColor(this.activeObjectId, color);
          }
        },
        addIcon: (iconType, iconColor) => {
          this.startDrawingMode('ICON');
          this.setDrawingIcon(iconType, iconColor);
        },
        setIconModeSelectable: () => {
          if (this._graphics && this._graphics.setIconModeSelectable) {
            this._graphics.setIconModeSelectable();
          }
        },
        endHandMode: () => {
          if (
            this._graphics &&
            this._graphics.getZoomMode &&
            this._graphics.getZoomMode() === zoomModes.HAND
          ) {
            this._graphics.endHandMode();
          }
        },
        cancelAddIcon: () => {
          this.ui.icon.clearIconType();
          this.changeSelectableAll(true);
          this.changeCursor('default');
          this.stopDrawingMode();
        },
        registerDefaultIcons: (type, path) => {
          const iconObj = {};
          iconObj[type] = path;
          this.registerIcons(iconObj);
        },
        registerCustomIcon: (imgUrl, file) => {
          const imagetracer = new Imagetracer();
          imagetracer.imageToSVG(
            imgUrl,
            (svgstr) => {
              const match = svgstr.match(/path[^>]*d="([^"]*)"/);
              if (!match) {
                return;
              }
              const [, svgPath] = match;
              const iconObj = {};
              iconObj[file.name] = svgPath;
              this.registerIcons(iconObj);
              this.addIcon(file.name, {
                left: 100,
                top: 100,
              });
            },
            Imagetracer.tracerDefaultOption()
          );
        },
      },
      this._commonAction()
    );
  },

  /**
   * Draw Action
   * @returns {Object} actions for ui draw
   * @private
   */
  _drawAction() {
    const ensureArrowListeners = () => {
      if (!this._graphics) {
        return;
      }
      attachArrowListeners(
        this._graphics.getCanvas(),
        () => this.ui.draw.arrowType,
        () => !this.ui || !this.ui.submenu || this.ui.submenu === 'draw'
      );
    };

    return extend(
      {
        setDrawMode: (type, settings) => {
          this.stopDrawingMode();
          ensureArrowListeners();
          const mode = type === 'free' ? 'FREE_DRAWING' : 'LINE_DRAWING';
          this.startDrawingMode(mode, settings);
        },
        setColor: (color) => {
          this.setBrush({
            color,
          });
        },
      },
      this._commonAction()
    );
  },

  /**
   * Mask Action
   * @returns {Object} actions for ui mask
   * @private
   */
  _maskAction() {
    return extend(
      {
        loadImageFromURL: (imgUrl, file) =>
          this.loadImageFromURL(this.toDataURL(), 'FilterImage').then(() =>
            this.addImageObject(imgUrl).then(() => {
              URL.revokeObjectURL(imgUrl || file);
              this._invoker.fire(eventNames.EXECUTE_COMMAND, historyNames.LOAD_MASK_IMAGE);
            })
          ),
        applyFilter: () => {
          this.applyFilter('mask', {
            maskObjId: this.activeObjectId,
          });
        },
      },
      this._commonAction()
    );
  },

  /**
   * Text Action
   * @returns {Object} actions for ui text
   * @private
   */
  _textAction() {
    return extend(
      {
        changeTextStyle: (styleObj, isSilent) => {
          if (this.activeObjectId) {
            this.changeTextStyle(this.activeObjectId, styleObj, isSilent);
          }
        },
      },
      this._commonAction()
    );
  },

  /**
   * Rotate Action
   * @returns {Object} actions for ui rotate
   * @private
   */
  _rotateAction() {
    return extend(
      {
        rotate: (angle, isSilent) => {
          this.rotate(angle, isSilent);
          this.ui.resizeEditor();
          this.ui.rotate.setRangeBarAngle('rotate', angle);
        },
        setAngle: (angle, isSilent) => {
          this.setAngle(angle, isSilent);
          this.ui.resizeEditor();
          this.ui.rotate.setRangeBarAngle('setAngle', angle);
        },
        getRotateTarget: () => {
          const canvas = this._graphics.getCanvas();
          const active = canvas ? canvas.getActiveObject() : null;

          return active && !active.__isLayerLocked ? active : null;
        },
        getCurrentAngle: () => {
          if (!this._graphics) {
            return 0;
          }

          return this._graphics.getComponent(componentNames.ROTATION).getCurrentAngle();
        },
      },
      this._commonAction()
    );
  },

  /**
   * Shape Action
   * @returns {Object} actions for ui shape
   * @private
   */
  _shapeAction() {
    return extend(
      {
        changeShape: (changeShapeObject, isSilent) => {
          if (this.activeObjectId) {
            this.changeShape(this.activeObjectId, changeShapeObject, isSilent);
          }
        },
        setDrawingShape: (shapeType, options) => {
          this.setDrawingShape(shapeType, options);
        },
        setShapeModeSelectable: () => {
          if (this._graphics && this._graphics.setShapeModeSelectable) {
            this._graphics.setShapeModeSelectable();
          }
        },
      },
      this._commonAction()
    );
  },

  /**
   * Crop Action
   * @returns {Object} actions for ui crop
   * @private
   */
  _cropAction() {
    return extend(
      {
        crop: () => {
          const cropRect = this.getCropzoneRect();
          if (cropRect && !isEmptyCropzone(cropRect)) {
            this.crop(cropRect)
              .then(() => {
                this.stopDrawingMode();
                this.ui.resizeEditor();
                this.ui.changeMenu('crop');
                this._invoker.fire(eventNames.EXECUTE_COMMAND, historyNames.CROP);
                if (this.ui && this.ui.layer) {
                  this.ui.layer.refresh();
                }
              })
              ['catch']((message) => Promise.reject(message));
          }
        },
        cancel: () => {
          this.stopDrawingMode();
          this.ui.changeMenu('crop');
        },
        getCropTarget: () => this.getCropTargetObject(),
        /* eslint-disable */
        preset: (presetType) => {
          switch (presetType) {
            case 'preset-square':
              this.setCropzoneRect(1 / 1);
              break;
            case 'preset-3-2':
              this.setCropzoneRect(3 / 2);
              break;
            case 'preset-4-3':
              this.setCropzoneRect(4 / 3);
              break;
            case 'preset-5-4':
              this.setCropzoneRect(5 / 4);
              break;
            case 'preset-7-5':
              this.setCropzoneRect(7 / 5);
              break;
            case 'preset-16-9':
              this.setCropzoneRect(16 / 9);
              break;
            default: {
              const cropper =
                this._graphics && this._graphics.getComponent
                  ? this._graphics.getComponent(componentNames.CROPPER)
                  : null;
              if (cropper && cropper._cropzone && cropper._cropzone.isValid()) {
                cropper._cropzone.presetRatio = null;
                this.ui.crop.changeApplyButtonStatus(true);
              } else {
                this.setCropzoneRect();
                this.ui.crop.changeApplyButtonStatus(false);
              }
              break;
            }
          }
        },
      },
      this._commonAction()
    );
  },

  /**
   * Resize Action
   * @returns {Object} actions for ui resize
   * @private
   */
  _resizeAction() {
    return extend(
      {
        // 仅在画板模式下重置缩放，避免打断图层缩放时的视口上下文
        resetZoom: () => {
          if (!this._graphics.getResizeTargetObject()) {
            this._graphics.resetZoom();
          }
        },
        getResizeTarget: () => this._graphics.getResizeTargetObject(),
        getCurrentDimensions: () => this._graphics.getCurrentDimensions(),
        preview: (actor, value, lockState) => {
          const currentDimensions = this._graphics.getCurrentDimensions();
          const originalDimensions =
            (this.ui && this.ui.resize && this.ui.resize._originalDimensions) || currentDimensions;
          const aspectRatio =
            originalDimensions && originalDimensions.height
              ? originalDimensions.width / originalDimensions.height
              : currentDimensions.width / currentDimensions.height;

          let dimensions = {};
          switch (actor) {
            case 'width':
              dimensions.width = value;
              dimensions.height = lockState
                ? Math.round(value / aspectRatio)
                : currentDimensions.height;
              break;
            case 'height':
              dimensions.height = value;
              dimensions.width = lockState
                ? Math.round(value * aspectRatio)
                : currentDimensions.width;
              break;
            default:
              dimensions = currentDimensions;
          }

          this._graphics.syncResizeDimensions(dimensions);

          if (lockState) {
            this.ui.resize.setWidthValue(dimensions.width);
            this.ui.resize.setHeightValue(dimensions.height);
          }
          this.ui.resize.changeApplyButtonStatus(true);
        },
        lockAspectRatio: (lockState) => {
          this._graphics.setResizeLockAspectRatio(lockState);
        },
        resize: (dimensions = null) => {
          if (!dimensions) {
            dimensions = this._graphics.getCurrentDimensions();
          }
          const isLayerTarget = Boolean(this._graphics.getResizeTargetObject());

          this.resize(dimensions)
            .then(() => {
              this._graphics.setOriginalDimensions(dimensions);
              this._graphics.syncResizeDimensions(dimensions);
              this.stopDrawingMode();
              if (!isLayerTarget) {
                this.ui.resizeEditor();
              }
              this.ui.changeMenu('resize');
            })
            ['catch']((message) => Promise.reject(message));
        },
        reset: (standByMode = false) => {
          const dimensions = this._graphics.getOriginalDimensions();

          if (dimensions) {
            this.ui.resize.setWidthValue(dimensions.width, true);
            this.ui.resize.setHeightValue(dimensions.height, true);
            this._graphics.syncResizeDimensions(dimensions);

            if (!standByMode) {
              this.stopDrawingMode();
              this.ui.resizeEditor();
              this.ui.changeMenu('resize');
            }
          }
        },
      },
      this._commonAction()
    );
  },

  /**
   * Compress Action
   * @returns {Object} actions for compress
   * @private
   */
  _compressAction() {
    return extend(
      {
        start: (options) => {
          const compress = this._graphics.getComponent(componentNames.COMPRESS);
          return compress ? compress.start(options) : Promise.resolve(null);
        },
        update: (options) => {
          const compress = this._graphics.getComponent(componentNames.COMPRESS);
          return compress ? compress.update(options) : Promise.resolve(null);
        },
        end: () => {
          const compress = this._graphics.getComponent(componentNames.COMPRESS);
          if (compress) {
            compress.end();
          }
        },
        apply: (options) => {
          return this.compress(options)
            .then((result) => {
              this.stopDrawingMode();
              this.ui.resizeEditor();
              this.ui.changeMenu('compress');
              return result;
            })
            ['catch']((message) => Promise.reject(message));
        },
        cancel: () => {
          const compress = this._graphics.getComponent(componentNames.COMPRESS);
          if (compress) {
            compress.end();
          }
          this.stopDrawingMode();
          this.ui.resizeEditor();
          this.ui.changeMenu('compress');
        },
        setSplitPosition: (percent) => {
          const compress = this._graphics.getComponent(componentNames.COMPRESS);
          if (compress) {
            compress.setSplitPosition(percent);
          }
        },
      },
      this._commonAction()
    );
  },

  /**
   * Flip Action
   * @returns {Object} actions for ui flip
   * @private
   */
  _flipAction() {
    return extend(
      {
        flip: (flipType) => this[flipType](),
        getFlipTarget: () => {
          const canvas = this._graphics.getCanvas();
          const active = canvas ? canvas.getActiveObject() : null;

          return active && !active.__isLayerLocked ? active : null;
        },
        getFlipSetting: () => {
          if (!this._graphics) {
            return null;
          }

          return this._graphics.getComponent(componentNames.FLIP).getCurrentSetting();
        },
      },
      this._commonAction()
    );
  },

  /**
   * Filter Action
   * @returns {Object} actions for ui filter
   * @private
   */
  _filterAction() {
    return extend(
      {
        applyFilter: (applying, type, options, isSilent) => {
          if (applying) {
            this.applyFilter(type, options, isSilent);
          } else if (this.hasFilter(type)) {
            this.removeFilter(type);
          }
        },
      },
      this._commonAction()
    );
  },

  /**
   * Image Editor Event Observer
   */
  setReAction() {
    if (this._graphics) {
      this._graphics.on('resizing', (dimensions) => {
        if (this.ui && this.ui.resize) {
          this.ui.resize.setWidthValue(dimensions.width);
          this.ui.resize.setHeightValue(dimensions.height);
          this.ui.resize.changeApplyButtonStatus(true);
        }
      });
    }

    this.on({
      undoStackChanged: (length) => {
        if (length) {
          this.ui.changeHelpButtonEnabled('undo', true);
          this.ui.changeHelpButtonEnabled('reset', true);
        } else {
          this.ui.changeHelpButtonEnabled('undo', false);
          this.ui.changeHelpButtonEnabled('reset', false);
        }
        this.ui.resizeEditor();
      },
      redoStackChanged: (length) => {
        if (length) {
          this.ui.changeHelpButtonEnabled('redo', true);
        } else {
          this.ui.changeHelpButtonEnabled('redo', false);
        }
        this.ui.resizeEditor();
      },
      /* eslint-disable complexity */
      objectActivated: (obj) => {
        this.activeObjectId = obj.id;

        this.ui.changeHelpButtonEnabled('delete', true);
        this.ui.changeHelpButtonEnabled('deleteAll', true);

        const isIconDrawingStay =
          this.ui.submenu === 'icon' &&
          this.getDrawingMode() === drawingModes.ICON &&
          obj.type !== 'icon' &&
          obj.type !== 'cropzone';

        if (obj.type === 'cropzone') {
          if (this.ui.crop) {
            this.ui.crop.changeApplyButtonStatus(Boolean(this.getCropzoneRect()));
          }
        } else if (isIconDrawingStay) {
          return;
        } else if (['rect', 'circle', 'triangle'].indexOf(obj.type) > -1) {
          // obj 是序列化的 props，需要获取真实 fabric 对象才能检查运行时标记
          const fabricObj = this._graphics.getActiveObject();
          const isMosaicShape =
            (fabricObj && fabricObj._isMosaicShape) || getFillTypeFromOption(obj.fill) === 'filter';
          const isLockedStayMenu = includes(
            ['lasso', 'rotate', 'flip', 'stitch', 'filter', 'compress'],
            this.ui.submenu
          );
          if (isMosaicShape) {
            // 保持在马赛克菜单，不切换到形状工具
            if (this.ui.submenu !== 'mosaic') {
              this.ui.changeMenu('mosaic', false, false);
            }
          } else if (!isLockedStayMenu) {
            if (this.getDrawingMode() !== 'SHAPE') {
              this.stopDrawingMode();
            }
            if (this.ui.submenu !== 'shape') {
              this.ui.changeMenu('shape', false, false);
            }
            if (this.ui.shape) {
              this.ui.shape.setShapeStatus({
                strokeColor: obj.stroke,
                strokeWidth: obj.strokeWidth,
                fillColor: obj.fill,
              });

              this.ui.shape.setMaxStrokeValue(Math.min(obj.width, obj.height));
            }
          }
        } else if (obj.type === 'path' || obj.type === 'line') {
          // 检查是否为马赛克画笔路径
          const fabricObj = this._graphics.getActiveObject();
          const isMosaicPath =
            (fabricObj && fabricObj._isMosaicPath) || (obj.stroke && obj.stroke.source);
          if (isMosaicPath) {
            if (this.ui.submenu !== 'mosaic') {
              this.ui.changeMenu('mosaic', false, false);
            }
          } else if (
            !includes(
              ['mosaic', 'draw', 'lasso', 'rotate', 'flip', 'stitch', 'filter', 'compress'],
              this.ui.submenu
            )
          ) {
            this.ui.changeMenu('draw', false, false);
            if (this.ui.draw) {
              this.ui.draw.changeStandbyMode();
            }
          }
        } else if (['i-text', 'text'].indexOf(obj.type) > -1) {
          if (
            !includes(
              ['text', 'lasso', 'rotate', 'flip', 'stitch', 'filter', 'compress'],
              this.ui.submenu
            )
          ) {
            this.ui.changeMenu('text', false, false);
          }

          if (this.ui.text) {
            this.ui.text.setTextStyleStateOnAction(obj);
          }
        } else if (obj.type === 'icon') {
          if (
            !includes(['lasso', 'rotate', 'flip', 'stitch', 'filter', 'compress'], this.ui.submenu)
          ) {
            if (this.getDrawingMode() !== 'ICON') {
              this.stopDrawingMode();
            }
            if (this.ui.submenu !== 'icon') {
              this.ui.changeMenu('icon', false, false);
            }
            if (this.ui.icon) {
              this.ui.icon.setIconPickerColor(obj.fill);
            }
          }
        } else if (obj.type === 'image') {
          this.ui.changeHelpButtonEnabled('delete', true);
        }
      },
      /* eslint-enable complexity */
      addText: (pos) => {
        const {
          textColor: fill = '#000000',
          fontSize = 50,
          fontStyle = 'normal',
          fontWeight = 'normal',
          underline = false,
          align = 'tie-text-align-left',
        } = this.ui.text || {};
        const textAlign = align ? align.replace('tie-text-align-', '') : 'left';
        const fontFamily = 'Noto Sans';
        const defaultText =
          this.ui && this.ui._locale ? this.ui._locale.localize('Text') : 'Double Click';

        this.addText(defaultText, {
          position: pos.originPosition,
          styles: { fill, fontSize, fontFamily, fontStyle, fontWeight, underline, textAlign },
        }).then((textProps) => {
          this.changeCursor('default');
          const fabricText =
            textProps && this._graphics ? this._graphics.getObject(textProps.id) : null;
          if (fabricText && fabricText.enterEditing) {
            fabricText.enterEditing();
            if (fabricText.selectAll) {
              fabricText.selectAll();
            }
          }
        });
      },
      addObjectAfter: (obj) => {
        if (obj.type === 'icon') {
          if (this.ui.icon && this.getDrawingMode() !== 'ICON') {
            this.ui.icon.changeStandbyMode();
          }
        } else if (obj.type === 'path') {
          if (this.ui.submenu === 'mosaic') {
            // 标记为马赛克画笔路径，防止 objectActivated 切换到画笔工具栏
            obj._isMosaicPath = true;
          }
        } else if (['rect', 'circle', 'triangle'].indexOf(obj.type) > -1) {
          this._handleShapeObjectAfter(obj);
        }
      },
      objectScaled: (obj) => {
        if (['i-text', 'text'].indexOf(obj.type) > -1) {
          if (this.ui.text) {
            this.ui.text.fontSize = toInteger(obj.fontSize);
          }
        } else if (['rect', 'circle', 'triangle'].indexOf(obj.type) >= 0 && this.ui.shape) {
          const { width, height } = obj;
          const strokeValue = this.ui.shape.getStrokeValue();

          if (width < strokeValue) {
            this.ui.shape.setStrokeValue(width);
          }
          if (height < strokeValue) {
            this.ui.shape.setStrokeValue(height);
          }
        }
      },
      selectionCleared: () => {
        this.activeObjectId = null;
        if (this.ui.submenu === 'text') {
          this.changeCursor('text');
        } else if (
          this._graphics &&
          this._graphics.shouldKeepModeOnDeselect
            ? !this._graphics.shouldKeepModeOnDeselect(this.ui.submenu) &&
              !this._graphics.shouldKeepModeOnDeselect(this.getDrawingMode())
            : !includes(
                [
                  'draw',
                  'crop',
                  'resize',
                  'shape',
                  'icon',
                  'mosaic',
                  'lasso',
                  'annotation',
                  'eraser',
                ],
                this.ui.submenu
              )
        ) {
          this.stopDrawingMode();
        }
      },
    });
  },

  /**
   * History Action
   * @returns {Object} history actions for ui
   * @private
   */
  _historyAction() {
    return {
      undo: (count) => this.undo(count),
      redo: (count) => this.redo(count),
    };
  },

  /**
   * Handle shape object after it's been added to the canvas.
   * Marks mosaic shapes and updates shape UI state for regular shapes.
   * @param {fabric.Object} obj - The shape object added
   * @private
   */
  _handleShapeObjectAfter(obj) {
    if (this.ui.submenu === 'mosaic') {
      const fabricObj = this._graphics.getObject(obj.id);

      // 标记真实 fabric 对象，防止后续 objectActivated 切换到形状工具栏
      if (fabricObj) {
        fabricObj._isMosaicShape = true;
      }
    } else if (this.ui.shape) {
      this.ui.shape.setMaxStrokeValue(Math.min(obj.width, obj.height));
      if (this.getDrawingMode() !== 'SHAPE') {
        this.ui.shape.changeStandbyMode();
      }
    }
  },

  /**
   * Get mosaic pattern canvas
   * @param {number} mosaicSize - mosaic size
   * @returns {HTMLCanvasElement|null} - mosaic pattern canvas
   * @private
   */
  _getMosaicPatternCanvas(mosaicSize) {
    const canvas = this._graphics.getCanvas();
    const canvasImage =
      this._graphics.canvasImage ||
      (this._graphics.getPrimaryImageObject ? this._graphics.getPrimaryImageObject() : null);
    if (!canvasImage) {
      return null;
    }

    const filtersLen = canvasImage.filters ? canvasImage.filters.length : 0;
    const cache = this._mosaicPatternCache;
    if (
      cache &&
      cache.canvasImage === canvasImage &&
      cache.mosaicSize === mosaicSize &&
      cache.width === canvas.width &&
      cache.height === canvas.height &&
      cache.angle === canvasImage.angle &&
      cache.filtersLen === filtersLen
    ) {
      return cache.resultCanvas;
    }

    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = canvas.width;
    tempCanvas.height = canvas.height;
    const ctx = tempCanvas.getContext('2d');

    // 直接在临时 Canvas 绘制背景图（考虑其缩放、位置和旋转等属性）
    canvasImage.render(ctx);

    const img = new fabric.Image(tempCanvas);
    const pixelateFilter = new fabric.Image.filters.Pixelate({
      blocksize: mosaicSize,
    });
    img.filters.push(pixelateFilter);
    img.applyFilters();

    const resultCanvas = img.toCanvasElement();
    this._mosaicPatternCache = {
      canvasImage,
      mosaicSize,
      width: canvas.width,
      height: canvas.height,
      angle: canvasImage.angle,
      filtersLen,
      resultCanvas,
    };

    return resultCanvas;
  },

  /**
   * Mosaic Action
   * @returns {Object} actions for ui mosaic
   * @private
   */
  _mosaicAction() {
    return extend(
      {
        setMosaicMode: (mode, settings) => {
          this.stopDrawingMode();
          if (mode === 'rect') {
            this.setDrawingShape('rect', {
              fill: {
                type: 'filter',
                filter: [{ pixelate: settings.size }],
              },
              strokeWidth: 0,
              stroke: 'transparent',
            });
            this.startDrawingMode('SHAPE');
          } else if (mode === 'brush') {
            this.startDrawingMode('FREE_DRAWING');
            const filteredCanvas = this._getMosaicPatternCanvas(settings.size);
            if (filteredCanvas) {
              const canvas = this._graphics.getCanvas();
              const brush = new fabric.PatternBrush(canvas);
              brush.source = filteredCanvas;
              brush.width = settings.width;
              canvas.freeDrawingBrush = brush;
            }
          }
        },
        changeMosaicSize: (mode, size) => {
          this.setDrawingShape('rect', {
            fill: {
              type: 'filter',
              filter: [{ pixelate: size }],
            },
            strokeWidth: 0,
            stroke: 'transparent',
          });

          if (this.activeObjectId) {
            const activeObj = this._graphics ? this._graphics.getObject(this.activeObjectId) : null;
            if (activeObj && activeObj._isMosaicShape) {
              this.changeShape(this.activeObjectId, {
                fill: {
                  type: 'filter',
                  filter: [{ pixelate: size }],
                },
              });
            }
          }

          if (mode === 'brush') {
            const filteredCanvas = this._getMosaicPatternCanvas(size);
            if (filteredCanvas) {
              const canvas = this._graphics.getCanvas();
              if (canvas.freeDrawingBrush) {
                canvas.freeDrawingBrush.source = filteredCanvas;
              }
            }
          }
        },
        changeMosaicBrushWidth: (width) => {
          this.setBrush({ width });
        },
      },
      this._commonAction()
    );
  },

  /**
   * Common Action
   * @returns {Object} common actions for ui
   * @private
   */
  _annotationAction() {
    return extend(
      {
        setStep: (step) => {
          const annotation = this._graphics.getComponent('ANNOTATION');
          annotation.setStep(step);
        },
        setShape: (shape) => {
          const annotation = this._graphics.getComponent('ANNOTATION');
          annotation.setShape(shape);
        },
        setColor: (color) => {
          const annotation = this._graphics.getComponent('ANNOTATION');
          annotation.setColor(color);
        },
        setTextColor: (textColor) => {
          const annotation = this._graphics.getComponent('ANNOTATION');
          annotation.setTextColor(textColor);
        },
        setFontSize: (fontSize) => {
          const annotation = this._graphics.getComponent('ANNOTATION');
          annotation.setFontSize(fontSize);
        },
        onStepChanged: (callback) => {
          this._graphics.on('annotationStepChanged', callback);
        },
        offStepChanged: (callback) => {
          if (this._graphics) {
            this._graphics.off('annotationStepChanged', callback);
          }
        },
      },
      this._commonAction()
    );
  },

  _commonAction() {
    const { TEXT, CROPPER, SHAPE, ZOOM, RESIZE, ANNOTATION, COMPRESS } = drawingModes;

    return {
      // eslint-disable-next-line complexity
      modeChange: (menu) => {
        switch (menu) {
          case drawingMenuNames.TEXT:
            this._changeActivateMode(TEXT);
            break;
          case drawingMenuNames.CROP:
            this.startDrawingMode(CROPPER);
            break;
          case drawingMenuNames.SHAPE:
            this._changeActivateMode(SHAPE);
            this.setDrawingShape(this.ui.shape.type, this.ui.shape.options);
            break;
          case drawingMenuNames.ZOOM:
            this.startDrawingMode(ZOOM);
            break;
          case drawingMenuNames.RESIZE:
            this.startDrawingMode(RESIZE);
            break;
          case drawingMenuNames.COMPRESS:
            this.startDrawingMode(COMPRESS);
            break;
          case drawingMenuNames.ANNOTATION:
            this._changeActivateMode(ANNOTATION);
            break;
          case drawingMenuNames.LASSO:
            this._changeActivateMode(drawingModes.LASSO);
            break;
          case drawingMenuNames.ERASER:
            this._changeActivateMode(drawingModes.ERASER);
            break;
          default:
            break;
        }
      },
      deactivateAll: this.deactivateAll.bind(this),
      changeSelectableAll: this.changeSelectableAll.bind(this),
      discardSelection: this.discardSelection.bind(this),
      stopDrawingMode: this.stopDrawingMode.bind(this),
    };
  },

  /**
   * Lasso Action
   * @returns {Object} actions for ui lasso
   * @private
   */
  _lassoAction() {
    return extend(
      {
        setLassoMode: (mode) => {
          const lasso = this._graphics.getComponent('LASSO');

          if (lasso) {
            lasso.setSelectType(mode);
          }

          this.startDrawingMode('LASSO', { selectType: mode });
        },
        getLassoMode: () => {
          const lasso = this._graphics.getComponent('LASSO');

          return lasso ? lasso.getSelectType() : 'rectangular';
        },
      },
      this._commonAction()
    );
  },

  /**
   * Eraser Action
   * @returns {Object} actions for ui eraser
   * @private
   */
  _eraserAction() {
    return extend(
      {
        setEraserMode: (width) => {
          this.startDrawingMode('ERASER', { width });
        },
        changeEraserWidth: (width) => {
          this.setBrush({ width });
        },
      },
      this._commonAction()
    );
  },

  /**
   * Stitch Action
   * @returns {Object} actions for ui stitch
   * @private
   */
  _stitchAction() {
    const refreshPanels = () => {
      if (this.ui && this.ui.layer) {
        this.ui.layer.refresh();
      }
    };

    const getCanvas = () => (this._graphics ? this._graphics.getCanvas() : null);

    const isStitchableImage = (obj) =>
      isManageableLayerObject(obj) &&
      obj.visible !== false &&
      obj.selectable !== false &&
      obj.type === 'image';

    const hasMultiImageSelection = (canvas) => {
      const active = canvas.getActiveObject ? canvas.getActiveObject() : null;
      if (!active || active.type !== 'activeSelection' || !active.getObjects) {
        return false;
      }

      return active.getObjects().filter(isStitchableImage).length >= 2;
    };

    const selectImageLayers = (canvas, images) => {
      if (images.length >= 2 && fabric && fabric.ActiveSelection) {
        canvas.setActiveObject(new fabric.ActiveSelection(images, { canvas }));
      } else if (images.length === 1) {
        canvas.setActiveObject(images[0]);
      } else if (canvas.discardActiveObject) {
        canvas.discardActiveObject();
      }
      canvas.renderAll();
    };

    const countSelectedManageable = (canvas) => {
      const active = canvas.getActiveObject ? canvas.getActiveObject() : null;
      if (!active) {
        return 0;
      }
      if (active.type === 'activeSelection' && active.getObjects) {
        return active.getObjects().filter(isManageableLayerObject).length;
      }

      return isManageableLayerObject(active) ? 1 : 0;
    };

    return extend(
      {
        getCanvas,
        prepareSelection: () => {
          const canvas = getCanvas();
          if (!canvas) {
            return;
          }
          this.stopDrawingMode();
          canvas.selection = true;
          if (this._graphics.isInImageCropEdit && this._graphics.isInImageCropEdit()) {
            this._graphics.cancelImageCropEdit();
          }
          if (!hasMultiImageSelection(canvas)) {
            selectImageLayers(canvas, getStitchableImageLayers(canvas));
          }
          refreshPanels();
        },
        getStitchContext: () => {
          const canvas = getCanvas();
          if (!canvas) {
            return {
              selectedCount: 0,
              selectedImageCount: 0,
              imageCount: 0,
              manageableCount: 0,
              borderStatus: null,
            };
          }
          const isVisibleUnlocked = (obj) =>
            isManageableLayerObject(obj) && obj.visible !== false && obj.selectable !== false;
          const selectedImages = getSelectedImageLayers(canvas);
          let borderStatus = null;
          if (selectedImages.length > 0) {
            const firstImage = selectedImages[0];
            borderStatus = {
              strokeWidth: typeof firstImage.strokeWidth === 'number' ? firstImage.strokeWidth : 0,
              stroke: firstImage.stroke || null,
            };
          }

          return {
            selectedCount: countSelectedManageable(canvas),
            selectedImageCount: selectedImages.length,
            imageCount: getStitchableImageLayers(canvas).length,
            manageableCount: canvas.getObjects().filter(isVisibleUnlocked).length,
            borderStatus,
          };
        },
        setImageBorder: (options, isSilent) => {
          const canvas = getCanvas();
          if (getSelectedImageLayers(canvas).length === 0) {
            return Promise.resolve();
          }

          return this.setImageBorder(options, isSilent).then((res) => {
            refreshPanels();

            return res;
          });
        },
        stitchLayers: (options) => {
          this.stopDrawingMode();

          return this.stitchLayers(options).then((res) => {
            if (this.ui && this.ui.resizeEditor) {
              this.ui.resizeEditor();
            }
            refreshPanels();

            return res;
          });
        },
        alignLayers: (alignType) => {
          this.stopDrawingMode();

          return this.alignLayers(alignType).then((res) => {
            refreshPanels();

            return res;
          });
        },
        getTrimOverlapPlan: (preferredAxis = null) => {
          const canvas = getCanvas();
          const targets = resolveArrangeTargets(canvas, null, true);

          return computeTrimOverlapPlan(targets, preferredAxis);
        },
        trimOverlapLayers: (options = {}) => {
          this.stopDrawingMode();

          return this.trimOverlapLayers(options).then((res) => {
            if (this.ui && this.ui.resizeEditor) {
              this.ui.resizeEditor();
            }
            refreshPanels();

            return res;
          });
        },
      },
      this._commonAction()
    );
  },

  /**
   * Layer Action
   * @returns {Object} actions for ui layer
   * @private
   */
  _layerAction() {
    const resolveLayerTarget = (id) => {
      if (!this._graphics) {
        return null;
      }
      if (id === 'background') {
        return this._graphics.getCanvasImage();
      }
      const direct = this._graphics.getObject(id);
      if (direct) {
        return direct;
      }
      const canvas = this._graphics.getCanvas();

      return (
        (canvas &&
          canvas.getObjects().find((obj) => obj && obj.layerGroupId === String(id))) ||
        null
      );
    };

    const refreshLayerPanel = () => {
      if (this.ui && this.ui.layer) {
        this.ui.layer.refresh();
      }
    };

    return extend(
      {
        addImage: (file) => this._mainAction().addImage(file),
        reorderLayer: (id, targetIndex) =>
          this.execute(commandNames.CHANGE_LAYER_ORDER, id, targetIndex),
        setLayerOpacity: (id, opacity) =>
          this.execute(commandNames.CHANGE_LAYER_OPACITY, id, opacity),
        setLayerVisibility: (id, visible) =>
          this.execute(commandNames.UPDATE_LAYER, 'visibility', id, { visible }).then(
            refreshLayerPanel
          ),
        setLayerLock: (id, locked) => {
          if (id === 'background') {
            return this.execute(commandNames.UPDATE_LAYER, 'unlockBackground', id, {
              defaultName: this.getImageName() || 'Background',
            }).then(refreshLayerPanel);
          }

          return this.execute(commandNames.UPDATE_LAYER, 'lock', id, { locked }).then(
            refreshLayerPanel
          );
        },
        removeLayer: (id) => {
          if (id === 'background') {
            return this.execute(commandNames.UPDATE_LAYER, 'removeBackground', id).then(
              refreshLayerPanel
            );
          }

          return resolveLayerTarget(id) ? this.removeObject(id) : Promise.resolve();
        },
        cloneLayer: (id) =>
          this.execute(commandNames.UPDATE_LAYER, 'clone', id).then(refreshLayerPanel),
        renameLayer: (id, name) =>
          this.execute(commandNames.UPDATE_LAYER, 'rename', id, { name }).then(refreshLayerPanel),
        selectLayer: (id) => {
          if (!this._graphics) {
            return;
          }
          if (this._graphics.isInImageCropEdit && this._graphics.isInImageCropEdit()) {
            this._graphics.cancelImageCropEdit();
          }
          const activeMode = this._graphics.getDrawingMode ? this._graphics.getDrawingMode() : '';
          if (activeMode === 'CROPPER' || activeMode === 'RESIZE') {
            this.stopDrawingMode();
            if (this.ui && (this.ui.submenu === 'crop' || this.ui.submenu === 'resize')) {
              this.ui.changeMenu(this.ui.submenu);
            }
          }
          const canvas = this._graphics.getCanvas();
          if (id === 'background') {
            canvas.discardActiveObject();
            canvas.renderAll();

            return;
          }
          const target = this._graphics.getObject(id);
          if (target && target.selectable) {
            canvas.setActiveObject(target);
            canvas.renderAll();

            return;
          }
          const groupObjs = canvas
            .getObjects()
            .filter((obj) => obj && obj.layerGroupId === String(id) && obj.selectable !== false);
          if (groupObjs.length === 1) {
            canvas.setActiveObject(groupObjs[0]);
            canvas.renderAll();
          } else if (groupObjs.length > 1 && fabric && fabric.ActiveSelection) {
            const sel = new fabric.ActiveSelection(groupObjs, { canvas });
            canvas.setActiveObject(sel);
            canvas.renderAll();
          }
        },
        selectLayers: (ids) => {
          if (!this._graphics || !Array.isArray(ids)) {
            return;
          }
          if (this._graphics.isInImageCropEdit && this._graphics.isInImageCropEdit()) {
            this._graphics.cancelImageCropEdit();
          }
          const activeMode = this._graphics.getDrawingMode ? this._graphics.getDrawingMode() : '';
          if (activeMode === 'CROPPER' || activeMode === 'RESIZE') {
            this.stopDrawingMode();
            if (this.ui && (this.ui.submenu === 'crop' || this.ui.submenu === 'resize')) {
              this.ui.changeMenu(this.ui.submenu);
            }
          }
          const canvas = this._graphics.getCanvas();
          const allObjects = canvas.getObjects();
          const objs = [];
          ids.forEach((id) => {
            const direct = this._graphics.getObject(id);
            if (direct && direct.selectable !== false) {
              objs.push(direct);

              return;
            }
            allObjects.forEach((obj) => {
              if (obj && obj.layerGroupId === String(id) && obj.selectable !== false) {
                objs.push(obj);
              }
            });
          });
          if (objs.length === 0) {
            canvas.discardActiveObject();
          } else if (objs.length === 1) {
            canvas.setActiveObject(objs[0]);
          } else if (fabric && fabric.ActiveSelection) {
            const sel = new fabric.ActiveSelection(objs, { canvas });
            canvas.setActiveObject(sel);
          }
          canvas.renderAll();
        },
        getEditContext: () =>
          this._graphics && this._graphics.getActiveEditContext
            ? this._graphics.getActiveEditContext()
            : null,
        onEditContextChange: (handler) => {
          if (this._graphics && this._graphics.on) {
            this._graphics.on('editContextChanged', handler);
            this._graphics.on(eventNames.ARTBOARD_CHANGED, handler);
          }
        },
        offEditContextChange: (handler) => {
          if (this._graphics && this._graphics.off) {
            this._graphics.off('editContextChanged', handler);
            this._graphics.off(eventNames.ARTBOARD_CHANGED, handler);
          }
        },
        getCanvas: () => (this._graphics ? this._graphics.getCanvas() : null),
        getCanvasImage: () => (this._graphics ? this._graphics.getCanvasImage() : null),
        getLegacyCanvasImage: () => (this._graphics ? this._graphics.canvasImage : null),
        getObject: (id) => (this._graphics ? this._graphics.getObject(id) : null),
        setLayerBlendMode: (id, blendMode) =>
          this.setLayerBlendMode(id, blendMode).then(refreshLayerPanel),
        groupLayers: (targetIds) => this.groupLayers(targetIds).then(refreshLayerPanel),
        ungroupLayer: (targetId) => this.ungroupLayer(targetId).then(refreshLayerPanel),
        mergeDownLayer: (targetId) => this.mergeDownLayer(targetId).then(refreshLayerPanel),
        mergeVisibleLayers: () => this.mergeVisibleLayers().then(refreshLayerPanel),
        enterImageCropEdit: (id) => this.enterImageCropEdit(id),
        getArtboard: () => (this._graphics ? this._graphics.getArtboard() : null),
        fitCanvasToLayers: () => {
          if (this._graphics) {
            if (this._graphics.isInImageCropEdit && this._graphics.isInImageCropEdit()) {
              this._graphics.cancelImageCropEdit();
            }
            const activeMode = this._graphics.getDrawingMode ? this._graphics.getDrawingMode() : '';
            if (
              activeMode === 'CROPPER' ||
              activeMode === 'RESIZE' ||
              activeMode === 'COMPRESS'
            ) {
              this.stopDrawingMode();
              if (
                this.ui &&
                (this.ui.submenu === 'crop' ||
                  this.ui.submenu === 'resize' ||
                  this.ui.submenu === 'compress')
              ) {
                this.ui.changeMenu(this.ui.submenu);
              }
            }
          }

          return this.fitCanvasToLayers().then((res) => {
            if (this.ui && this.ui.resizeEditor) {
              this.ui.resizeEditor();
            }
            refreshLayerPanel();
            if (this.ui && this.ui.submenu === 'stitch' && this.ui.stitch) {
              this.ui.stitch.syncState();
            }

            return res;
          });
        },
        setArtboardBackground: (background) =>
          this.setArtboardBackground(background).then(refreshLayerPanel),
        updateArtboardDimension: (dimension) =>
          this.updateArtboard('dimension', dimension).then((res) => {
            this.ui.resizeEditor();
            refreshLayerPanel();

            return res;
          }),
      },
      this._commonAction()
    );
  },

  /**
   * Mixin
   * @param {ImageEditor} ImageEditor instance
   */
  mixin(ImageEditor) {
    extend(ImageEditor.prototype, this);
  },
};
