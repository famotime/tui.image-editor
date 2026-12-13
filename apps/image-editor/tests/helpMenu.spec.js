import {
  COMMAND_HELP_MENUS,
  DELETE_HELP_MENUS,
  VIEW_HELP_MENUS,
  ZOOM_HELP_MENUS,
} from '@/consts';
import { makeHelpMenuWithPartitions } from '@/ui/helpMenu';

describe('helpMenu', () => {
  it('groups help menus with partition placeholders', () => {
    const allEnabledFlags = { helpMenus: {} };

    expect(makeHelpMenuWithPartitions(allEnabledFlags)).toEqual([
      ...ZOOM_HELP_MENUS,
      '',
      ...COMMAND_HELP_MENUS,
      '',
      ...DELETE_HELP_MENUS,
      '',
      ...VIEW_HELP_MENUS,
      '',
      'load',
      'addImage',
      'download',
    ]);
  });

  it('filters disabled help menus and collapses adjacent or edge partitions', () => {
    const flags = {
      helpMenus: {
        zoomIn: false,
        zoomOut: false,
        zoomReset: false,
        hand: false,
        delete: false,
        deleteAll: false,
        load: false,
        download: false,
      },
    };

    expect(makeHelpMenuWithPartitions(flags)).toEqual([
      ...COMMAND_HELP_MENUS,
      '',
      ...VIEW_HELP_MENUS,
      '',
      'addImage',
    ]);
  });

  it('returns empty array when all help menus are disabled', () => {
    const flags = {
      helpMenus: {
        zoomIn: false,
        zoomOut: false,
        zoomReset: false,
        hand: false,
        undo: false,
        redo: false,
        history: false,
        reset: false,
        delete: false,
        deleteAll: false,
        viewOriginal: false,
        load: false,
        addImage: false,
        download: false,
      },
    };

    expect(makeHelpMenuWithPartitions(flags)).toEqual([]);
  });
});
