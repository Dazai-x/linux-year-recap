// The export dialog: format, size, preview, and every way to share.
import { exportGif, exportPng, scrambled, SIZES } from '../card/export.js';
import { $, check, choices } from './dom.js';

const FORMATS = { png: ['Image', 'PNG'], gif: ['Animation', 'GIF'] };

/**
 * @param app { scene(overrides), tour(): string[], period(), postText(), say(message, bad) }
 */
export function initExport(app) {
  let format = 'png';
  let size = 'card';
  let made = {}; // finished files for the card as it is now, by format, size and tour
  let take = 0; // goes up when a film is no longer wanted

  const say = (message) => { $('exportStatus').textContent = message; };
  const key = () => (format === 'gif' ? `gif${$('tour').checked}` : size);
  const failed = (error) => {
    $('dialog').close();
    app.say(error.message === 'scrambled'
      ? 'Your browser scrambles saved pictures to protect your privacy. Allow canvas access for this site (look for a picture icon in the address bar) and export again, or take a screenshot of the card.'
      : "The card couldn't be exported. Your browser may be blocking canvas access; try a private window.", true);
  };

  function ready(on) {
    $('filming').hidden = on;
    for (const id of ['download', 'post']) $(id).ariaDisabled = String(!on);
    for (const id of ['share', 'copy']) $(id).disabled = !on;
  }

  /** Makes the chosen file, unless it is there already, and shows it. */
  async function prepare() {
    const wanted = key();
    const mine = ++take;
    const film = format === 'gif';
    $('size').hidden = film;
    $('tourBox').hidden = !film || app.tour().length < 2;
    $('download').textContent = `Download ${FORMATS[format][1]}`;
    $('copy').hidden = film || !(navigator.clipboard?.write && window.ClipboardItem); // no clipboard takes GIFs
    if (!made[wanted]) {
      if (scrambled()) throw new Error('scrambled');
      $('progress').value = 0;
      $('filmingLabel').textContent = film ? 'Filming your card' : 'Drawing your card';
      ready(false);
      await new Promise((r) => setTimeout(r, 30)); // so the message shows before the work starts
      let blob;
      if (film) {
        const pages = $('tour').checked && app.tour().length > 1 ? app.tour() : [null];
        const scenes = pages.map((page) => app.scene(page ? { page } : {}));
        blob = await exportGif(scenes, (share) => {
          if (mine === take) $('progress').value = share;
          return mine === take;
        });
      } else {
        blob = await exportPng(app.scene(SIZES[size].shape ? { shape: SIZES[size].shape } : {}), size);
      }
      if (!blob || mine !== take) return;
      const name = `year-recap-${app.period()}${film || size === 'card' ? '' : `-${size}`}.${format}`;
      const file = new File([blob], name, { type: blob.type });
      made[wanted] = { file, url: URL.createObjectURL(blob) };
    }
    const { file, url } = made[wanted];
    $('shot').src = url;
    $('download').href = url;
    $('download').download = file.name;
    const canShare = matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] });
    $('share').hidden = !canShare;
    $('download').classList.toggle('main', !canShare);
    ready(true);
  }
  const again = () => { say(''); prepare().catch(failed); };

  choices('format', Object.entries(FORMATS).map(([id, [label]]) => [id, label]), (v) => { format = v; again(); });
  choices('size', Object.entries(SIZES).map(([id, { name }]) => [id, name]), (v) => { size = v; again(); });
  $('tour').addEventListener('change', again);

  $('export').addEventListener('click', () => {
    Object.values(made).forEach(({ url }) => URL.revokeObjectURL(url));
    made = {};
    $('post').href = `https://x.com/intent/post?text=${encodeURIComponent(app.postText())}`;
    check('format', format);
    check('size', size);
    $('shot').removeAttribute('src');
    $('dialog').showModal();
    again();
  });
  $('dialog').addEventListener('close', () => { take++; });
  $('close').addEventListener('click', () => $('dialog').close());
  $('dialog').addEventListener('click', (e) => { if (e.target === $('dialog')) $('dialog').close(); });

  $('download').addEventListener('click', () => say('Saved to your downloads. If nothing happened, press and hold the picture (or right-click it) to save it.'));
  $('post').addEventListener('click', () => {
    $('download').click(); // the link itself opens X in a new tab
    say(`X can't receive files from a website, so attach ${made[key()].file.name} from your downloads to the post.`);
  });
  $('share').addEventListener('click', async () => {
    try {
      await navigator.share({ files: [made[key()].file], text: app.postText() });
    } catch (error) {
      if (error.name !== 'AbortError') say("Your phone didn't accept the file. Download it and share it from your gallery.");
    }
  });
  $('copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': made[key()].file })]);
      say('Copied. Paste it into your post.');
    } catch {
      say("Your browser didn't allow copying. Download the image instead.");
    }
  });
}
