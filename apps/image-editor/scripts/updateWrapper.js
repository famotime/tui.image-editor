/* eslint-disable */
const path = require('path');
const fs = require('fs');

const LERNA_JSON_PATH = path.join(__dirname, '../../../lerna.json');
const CORE_PACKAGE_JSON_PATH = path.join(__dirname, '../package.json');
const REACT_PACKAGE_JSON_PATH = path.join(__dirname, '../../react-image-editor/package.json');
const VUE_PACKAGE_JSON_PATH = path.join(__dirname, '../../vue-image-editor/package.json');

const lernaConfig = require(LERNA_JSON_PATH);
const corePackage = require(CORE_PACKAGE_JSON_PATH);
const reactPackage = require(REACT_PACKAGE_JSON_PATH);
const vuePackage = require(VUE_PACKAGE_JSON_PATH);

const version = corePackage.version;

lernaConfig.version = version;
fs.writeFileSync(LERNA_JSON_PATH, `${JSON.stringify(lernaConfig, null, 2)}\n`);

reactPackage.version = version;
reactPackage.dependencies['tui-image-editor'] = `^${version}`;

fs.writeFileSync(REACT_PACKAGE_JSON_PATH, `${JSON.stringify(reactPackage, null, 2)}\n`);

vuePackage.version = version;
vuePackage.dependencies['tui-image-editor'] = `^${version}`;

fs.writeFileSync(VUE_PACKAGE_JSON_PATH, `${JSON.stringify(vuePackage, null, 2)}\n`);
