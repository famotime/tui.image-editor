/*eslint-disable*/
var fs = require('fs');
var path = require('path');
var rootPkg = require('../../package.json');
var pkg = require('./package.json');

var tsVersion = /[0-9.]+/.exec(rootPkg.devDependencies.typescript)[0];
var declareFilePath = path.join(__dirname, 'index.d.ts');
var declareRows = [];
var TS_BANNER = [
  '// Type definitions for TOAST UI Image Editor v' + pkg.version,
  '// TypeScript Version: ' + tsVersion,
].join('\n');

fs.readFile(declareFilePath, 'utf8', function (error, data) {
  if (error) {
    throw error;
  }

  declareRows = data.toString().split(/\r?\n/);
  var eol = data.indexOf('\r\n') !== -1 ? '\r\n' : '\n';
  var nextRows = declareRows.slice();
  nextRows.splice(0, 2, TS_BANNER.split('\n')[0], TS_BANNER.split('\n')[1]);
  var nextContent = nextRows.join(eol);

  if (nextContent === data) {
    console.log('Typescript banner is already up to date.');
    return;
  }

  fs.writeFile(declareFilePath, nextContent, 'utf8', function (error) {
    if (error) {
      throw error;
    }

    console.log('Completed Write Banner for Typescript!');
  });
});
