const { readFileSync, writeFileSync, mkdirSync } = require('node:fs');
const { join } = require('node:path');

const read = (file) => readFileSync(join(__dirname, file), 'utf8');
const fighterArt = {};
for (const fighter of ['courier', 'boxer', 'acrobat', 'robot']) {
  fighterArt[fighter] = {};
  for (const pose of ['idle', 'punch']) {
    const asset = readFileSync(join(__dirname, 'src', 'fighters', `${fighter}-${pose}.webp`));
    fighterArt[fighter][pose] = 'data:image/webp;base64,' + asset.toString('base64');
  }
}
const html = read('src/index.html')
  .replace('<!-- STYLES -->', () => '<style>\n' + read('src/styles.css') + '\n</style>')
  .replace('<!-- SCRIPTS -->', () => '<script>\n' +
    'const fighterArt = ' + JSON.stringify(fighterArt) + ';\n' +
    ['src/game.js', 'src/words.js', 'src/app.js'].map(read).join('\n\n') + '\n</script>');
mkdirSync(join(__dirname, 'dist'), { recursive: true });
writeFileSync(join(__dirname, 'dist/index.html'), html);
