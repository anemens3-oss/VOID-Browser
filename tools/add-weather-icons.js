const fs = require('node:fs');
const vm = require('node:vm');
const content = fs.readFileSync('src/icons.js', 'utf8');
const icons = vm.runInNewContext(content + ';icons');
for (const name of ['sun','cloud-sun','cloud','cloud-fog','cloud-rain','cloud-snow','cloud-lightning']) {
  icons[name] = fs.readFileSync('node_modules/lucide-static/icons/' + name + '.svg', 'utf8').replace(/<!--[\s\S]*?-->/g, '');
}
fs.writeFileSync('src/icons.js', 'const icons=' + JSON.stringify(icons));
