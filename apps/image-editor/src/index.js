import ImageEditor from '@/imageEditor';
import '@css/index.styl';

// commands
import '@/command/addIcon';
import '@/command/addImageObject';
import '@/command/addObject';
import '@/command/addShape';
import '@/command/addText';
import '@/command/applyEraser';
import '@/command/applyFilter';
import '@/command/changeIconColor';
import '@/command/changeShape';
import '@/command/changeText';
import '@/command/changeTextStyle';
import '@/command/clearObjects';
import '@/command/flip';
import '@/command/loadImage';
import '@/command/removeFilter';
import '@/command/removeObject';
import '@/command/resizeCanvasDimension';
import '@/command/rotate';
import '@/command/setObjectProperties';
import '@/command/setObjectPosition';
import '@/command/changeSelection';
import '@/command/resize';
import '@/command/compress';
import '@/command/changeLayerOrder';
import '@/command/changeLayerOpacity';
import '@/command/updateLayer';
import '@/command/cropImageObject';
import '@/command/updateArtboard';
import '@/command/arrangeLayers';
import '@/command/groupLayers';
import '@/command/mergeLayers';

import zhCN from '@/ui/locale/zh_CN';
import {
  FEATURE_FLAGS,
  isMenuEnabled,
  isMenuDisabled,
  isHelpMenuEnabled,
  isHelpMenuDisabled,
  isPanelEnabled,
  isPanelDisabled,
  getEnabledMenus,
} from '@/featureFlags/featureFlags';

ImageEditor['default'] = ImageEditor;
ImageEditor.localeZhCN = zhCN;
ImageEditor.FEATURE_FLAGS = FEATURE_FLAGS;
ImageEditor.isMenuEnabled = isMenuEnabled;
ImageEditor.isMenuDisabled = isMenuDisabled;
ImageEditor.isHelpMenuEnabled = isHelpMenuEnabled;
ImageEditor.isHelpMenuDisabled = isHelpMenuDisabled;
ImageEditor.isPanelEnabled = isPanelEnabled;
ImageEditor.isPanelDisabled = isPanelDisabled;
ImageEditor.getEnabledMenus = getEnabledMenus;

export default ImageEditor;
export {
  ImageEditor,
  zhCN as localeZhCN,
  FEATURE_FLAGS,
  isMenuEnabled,
  isMenuDisabled,
  isHelpMenuEnabled,
  isHelpMenuDisabled,
  isPanelEnabled,
  isPanelDisabled,
  getEnabledMenus,
};
