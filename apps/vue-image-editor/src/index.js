import TuiImageEditor from 'tui-image-editor';
import ImageEditor from './ImageEditor.vue';

const STATIC_EXPORT_KEYS = [
  'localeZhCN',
  'FEATURE_FLAGS',
  'isMenuEnabled',
  'isMenuDisabled',
  'isHelpMenuEnabled',
  'isHelpMenuDisabled',
  'isPanelEnabled',
  'isPanelDisabled',
  'getEnabledMenus',
];

STATIC_EXPORT_KEYS.forEach((key) => {
  if (TuiImageEditor && Object.prototype.hasOwnProperty.call(TuiImageEditor, key)) {
    ImageEditor[key] = TuiImageEditor[key];
  }
});

export { ImageEditor };
