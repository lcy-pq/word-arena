const { readFileSync, writeFileSync, mkdirSync } = require('node:fs');
const { join } = require('node:path');

const read = (file) => readFileSync(join(__dirname, file), 'utf8');
const arena = readFileSync(join(__dirname, 'src', 'arena.webp')).toString('base64');
const arenaTheme = readFileSync(join(__dirname, 'src', 'arena-theme.ogg')).toString('base64');
const styles = read('src/styles.css').replace('url("arena.webp")', () => 'url("data:image/webp;base64,' + arena + '")');
const fighterArt = {};
for (const fighter of ['courier', 'boxer', 'acrobat', 'robot']) {
  fighterArt[fighter] = {};
  for (const pose of ['idle', 'punch']) {
    const asset = readFileSync(join(__dirname, 'src', 'fighters', `${fighter}-${pose}.webp`));
    fighterArt[fighter][pose] = 'data:image/webp;base64,' + asset.toString('base64');
  }
}
const html = read('src/index.html')
  .replace('<!-- STYLES -->', () => '<style>\n' + styles + '\n</style>')
  .replace('<!-- SCRIPTS -->', () => '<script>\n' +
    'const fighterArt = ' + JSON.stringify(fighterArt) + ';\n' +
    'const arenaTheme = ' + JSON.stringify(arenaTheme) + ';\n' +
    ['src/game.js', 'src/words.js', 'src/audio.js', 'src/app.js'].map(read).join('\n\n') + '\n</script>');
mkdirSync(join(__dirname, 'dist'), { recursive: true });
writeFileSync(join(__dirname, 'dist/index.html'), html);
