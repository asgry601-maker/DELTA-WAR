"use strict";
var fs = require("fs");
var path = require("path");
var vm = require("vm");
var root = path.resolve(__dirname, "..");
var checked = 0;
function walk(dir) {
  fs.readdirSync(dir).forEach(function (name) {
    var full = path.join(dir, name), stat = fs.statSync(full);
    if (stat.isDirectory()) walk(full);
    else if (/\.js$/i.test(name)) {
      new vm.Script(fs.readFileSync(full, "utf8"), { filename: path.relative(root, full) });
      checked += 1;
    }
  });
}
walk(path.join(root, "src"));
console.log("JavaScript syntax OK: " + checked + " files checked.");
