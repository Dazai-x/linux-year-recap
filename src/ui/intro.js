// The introduction: where the history file is, why it is safe to load, and what
// to do with the card. It opens with the site and again from the History window.
import { $, check, choices, copyText, make } from './dom.js';
import { icon } from './icons.js';

const file = (name, shell) => ({ name, shell });
const folder = (name, ...inside) => ({ name, inside });

const PLACES = {
  linux: {
    name: 'Linux',
    tree: folder('/home/you', folder('Documents'), folder('.local', folder('share', folder('fish', file('fish_history', 'fish')))), file('.bash_history', 'bash'), file('.zsh_history', 'zsh')),
    tip: 'Files that start with a dot are hidden. Press Ctrl+H in the file chooser to see them. bash saves this session only when it closes, so run this first:',
    code: 'history -a',
  },
  wsl: {
    name: 'WSL',
    tree: folder('\\\\wsl.localhost', folder('Ubuntu', folder('home', folder('you', file('.bash_history', 'bash'), file('.zsh_history', 'zsh'))))),
    tip: 'Quick way: run this in your WSL terminal. Explorer opens at the right folder, and you can drag the file onto this page.',
    code: 'cd ~ && explorer.exe .',
  },
  windows: {
    name: 'Windows',
    tree: folder('C:\\Users\\you', folder('AppData', folder('Roaming', folder('Microsoft', folder('Windows', folder('PowerShell', folder('PSReadLine', file('ConsoleHost_history.txt', 'PowerShell')))))))),
    tip: 'Quick way: run this in PowerShell. It opens that folder, and you can drag the file onto this page.',
    code: 'explorer (Split-Path (Get-PSReadLineOption).HistorySavePath)',
  },
  mac: {
    name: 'macOS',
    tree: folder('/Users/you', folder('Desktop'), folder('.local', folder('share', folder('fish', file('fish_history', 'fish')))), file('.bash_history', 'bash'), file('.zsh_history', 'zsh')),
    tip: 'Files that start with a dot are hidden. Press Cmd+Shift+. in the file chooser to see them. Or press Cmd+Shift+G there and paste this:',
    code: '~/.zsh_history',
  },
};

/** Draws a folder tree that opens line by line, down to the file. */
function drawTree(root) {
  let order = 0;
  const branch = (node) => {
    const target = Boolean(node.shell);
    const line = make('span', { className: target ? 'leaf goal' : 'leaf' }, icon(target ? 'target' : 'folder'), make('b', { textContent: node.name }));
    if (target) line.append(make('i', { textContent: node.shell }));
    line.style.animationDelay = `${order++ * 90}ms`;
    const item = make('li', {}, line);
    if (node.inside?.length) item.append(make('ul', {}, ...node.inside.map(branch)));
    return item;
  };
  return make('ul', { className: 'tree' }, branch(root));
}

const scene = (...parts) => make('div', { className: 'scene' }, ...parts);
const points = (...lines) => make('ul', { className: 'points' }, ...lines.map((text) => make('li', { textContent: text })));

/**
 * @param {{platform: string, choose: () => void}} o platform: a key of PLACES to
 *   start with. choose: opens the file chooser
 * @returns {{open: (step?: number, greeting?: string) => void}}
 */
export function initIntro({ platform, choose }) {
  const box = $('intro');
  let step = 0;

  function place(id) {
    const { tree, tip, code } = PLACES[id];
    $('treeBox').replaceChildren(drawTree(tree));
    $('treeTip').textContent = tip;
    $('treeCode').textContent = code ?? '';
    $('treeRun').hidden = !code;
  }
  choices('platform', Object.entries(PLACES).map(([id, { name }]) => [id, name]), place);
  check('platform', platform);
  place(platform);
  $('treeCopy').addEventListener('click', () => copyText($('treeCopy'), $('treeCode').textContent));

  $('step1').append(
    scene(icon('target', 4), icon('arrow', 3), icon('monitor', 6), icon('cross', 3), icon('cloud', 4)),
    points('Your file is read right here, in this tab. It is never uploaded.', 'Only command names and times are kept. No arguments, paths or passwords.', 'Close the tab and it is all gone. It even works with the internet unplugged.'),
  );
  $('step2').append(
    scene(icon('monitor', 6), make('b', { className: 'versus', textContent: 'VS' }), icon('monitor', 6), icon('trophy', 4)),
    points('Pick your distros, window and colours, and get roasted.', 'Export it as an image or a GIF that types itself.', 'Send a friend your link and see who really lives in the terminal.'),
  );

  const titles = ['1. Find your history file', "2. Don't worry, it stays with you", '3. Then show it off'];
  function show(to) {
    step = to;
    titles.forEach((_, i) => { $(`step${i}`).hidden = i !== step; });
    $('introTitle').textContent = titles[step];
    $('introBack').hidden = step === 0;
    $('introNext').hidden = step === 2;
    $('introDemo').hidden = step !== 2;
    $('introSkip').hidden = step === 2;
    $('introFile').classList.toggle('main', step === 2);
    $('introNext').classList.toggle('main', step !== 2);
    $('dots').replaceChildren(...titles.map((_, i) => make('i', { className: i === step ? 'on' : '' })));
  }
  $('introBack').addEventListener('click', () => show(step - 1));
  $('introNext').addEventListener('click', () => show(step + 1));
  $('introSkip').addEventListener('click', () => box.close());
  $('introDemo').addEventListener('click', () => box.close());
  $('introFile').addEventListener('click', choose);

  return {
    open(to = 0, greeting = '') {
      $('greeting').textContent = greeting;
      show(to);
      if (!box.open) box.showModal();
      (step === 2 ? $('introFile') : $('introNext')).focus();
    },
  };
}
