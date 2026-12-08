import { defineManifest } from '@crxjs/vite-plugin';

export default defineManifest({
  manifest_version: 3,
  name: '__MSG_extName__',
  description: '__MSG_extDescription__',
  default_locale: 'ru',
  version: '1.0.0',
  icons: { '16': 'icons/16.png', '32': 'icons/32.png', '48': 'icons/48.png', '128': 'icons/128.png' },
  action: {
    default_title: '__MSG_actionTitle__',
    default_popup: 'src/popup/popup.html',
    default_icon: { '16': 'icons/16.png', '32': 'icons/32.png' },
  },
  background: { service_worker: 'src/background/index.ts', type: 'module' },
  options_ui: { page: 'src/options/options.html', open_in_tab: true },
  permissions: ['activeTab', 'scripting', 'debugger', 'storage', 'contextMenus', 'downloads', 'clipboardWrite', 'notifications'],
  commands: {
    'capture-full': { suggested_key: { default: 'Alt+Shift+F' }, description: '__MSG_cmdFull__' },
    'capture-visible': { suggested_key: { default: 'Alt+Shift+V' }, description: '__MSG_cmdVisible__' },
  },
  web_accessible_resources: [],
});
