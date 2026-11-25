import { COMMAND_HELP_MENUS, DELETE_HELP_MENUS, VIEW_HELP_MENUS, ZOOM_HELP_MENUS } from '@/consts';
import { FEATURE_FLAGS, isHelpMenuEnabled } from '@/featureFlags/featureFlags';

const FILE_HELP_MENUS = ['load', 'addImage', 'download'];

export function makeHelpMenuWithPartitions(flags = FEATURE_FLAGS) {
  const groups = [
    ZOOM_HELP_MENUS,
    COMMAND_HELP_MENUS,
    DELETE_HELP_MENUS,
    VIEW_HELP_MENUS,
    FILE_HELP_MENUS,
  ];
  const result = [];

  groups.forEach((group) => {
    const enabledItems = group.filter((menuName) => isHelpMenuEnabled(menuName, flags));
    if (enabledItems.length > 0) {
      if (result.length > 0) {
        result.push('');
      }
      result.push(...enabledItems);
    }
  });

  return result;
}

export const HELP_MENU_TITLE_KEYS = {
  zoomIn: 'ZoomIn',
  zoomOut: 'ZoomOut',
  zoomReset: 'ZoomReset',
  hand: 'Hand',
  undo: 'Undo',
  redo: 'Redo',
  history: 'History',
  reset: 'Reset',
  delete: 'Delete',
  deleteAll: 'DeleteAll',
  viewOriginal: 'ViewOriginal',
  load: 'Load',
  addImage: 'AddImage',
  download: 'Download',
};
