// The typo hall of fame. A name counts as a typo when it is one slip away from
// a command this person really uses, and uses far more often.
import { KNOWN } from './known.js';

const CLASSICS = { sl: 'ls', lls: 'ls', sls: 'ls', gti: 'git', igt: 'git', got: 'git', gut: 'git', gi: 'git', claer: 'clear', clera: 'clear', cler: 'clear', celar: 'clear', lcear: 'clear', clea: 'clear', vmi: 'vim', ivm: 'vim', bim: 'vim', cta: 'cat', dc: 'cd', suod: 'sudo', shh: 'ssh', exot: 'exit', eixt: 'exit', mkae: 'make', maek: 'make', cs: 'cd', pc: 'cp', mr: 'rm', nao: 'nano', grpe: 'grep' };

/** True when a and b differ by one letter added, dropped, changed or swapped. */
export function oneSlip(a, b) {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  if (x.length === y.length) return x.slice(1) === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
  return x.length > y.length ? x.slice(1) === y : y.slice(1) === x;
}

/**
 * @param {Map<string, number>} counts how often each name was used
 * @returns {{name: string, meant: string, count: number}[]} most frequent first
 */
export function findTypos(counts) {
  const real = [...counts].filter(([name, n]) => name.length >= 4 && n >= 5 && KNOWN.has(name) && !Object.hasOwn(CLASSICS, name));
  const found = [];
  for (const [name, count] of counts) {
    let meant = null;
    if (Object.hasOwn(CLASSICS, name)) {
      const target = CLASSICS[name];
      if ((counts.get(target) ?? 0) >= count) meant = target;
    } else if (!KNOWN.has(name) && name.length >= 3 && /^[a-z0-9-]+$/.test(name)) {
      meant = real.filter(([word, n]) => n >= count * 5 && oneSlip(name, word)).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    }
    if (meant) found.push({ name, meant, count });
  }
  return found.sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : 1));
}

// Commands worth pointing at when someone used them once.
const ODD = new Set('chattr lsattr strace ltrace fuser disown tac nl yes cal shred ed objdump nm readelf hexdump xxd od comm sync vmstat iostat apropos whatis cowsay fortune toilet figlet cmatrix asciiquarium lolcat nohup chsh swapon dmidecode blkid cryptsetup binwalk socat mtr tshark arping expr factor units banner look script wall mesg rev cksum tput stty getent namei pathchk nltest certutil bitsadmin attrib assoc cacls driverquery Get-Acl Out-GridView Get-WinEvent'.split(' '));

/** The command this person used least, favouring a properly odd one. */
export function rarest(visible, typos = []) {
  const slips = new Set(typos.map((t) => t.name));
  const usable = visible.filter((c) => KNOWN.has(c.name) && !slips.has(c.name));
  if (usable.length < 6) return null; // everything is rare in a tiny history
  const odd = usable.filter((c) => ODD.has(c.name) && c.count <= 5);
  const pool = odd.length ? odd : usable;
  return pool.reduce((best, c) => (c.count < best.count || (c.count === best.count && c.name.length > best.name.length) ? c : best));
}
