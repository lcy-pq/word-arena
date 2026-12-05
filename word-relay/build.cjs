const { readFileSync, writeFileSync, mkdirSync } = require('node:fs');
const { join } = require('node:path');

const read = (file) => readFileSync(join(__dirname, file), 'utf8');
const html = read('src/index.html')
  .replace('<!-- STYLES -->', () => '<style>\n' + read('src/styles.css') + '\n</style>')
  .replace('<!-- SCRIPTS -->', () => '<script>\n' +
    ['src/game.js', 'src/words.js', 'src/app.js'].map(read).join('\n\n') + '\n</script>');
mkdirSync(join(__dirname, 'dist'), { recursive: true });
writeFileSync(join(__dirname, 'dist/index.html'), html);
