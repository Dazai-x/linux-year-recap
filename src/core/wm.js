// Desktops and window managers: the ones to pick from, and a guess from the history.
import { cleanTitle } from './persona.js';

export const WMS = {
  Desktops: ['KDE', 'GNOME', 'Xfce', 'Cinnamon', 'MATE', 'COSMIC', 'Budgie', 'LXQt', 'Pantheon', 'Enlightenment'],
  Tiling: ['Hyprland', 'Sway', 'niri', 'i3', 'bspwm', 'dwm', 'awesome', 'Qtile', 'xmonad', 'herbstluftwm', 'River', 'LeftWM'],
  Floating: ['Openbox', 'Fluxbox', 'IceWM', 'labwc', 'Wayfire', 'Window Maker'],
  macOS: ['Aqua', 'yabai', 'AeroSpace', 'Amethyst', 'Rectangle', 'Hammerspoon', 'Stage Manager'],
  Windows: ['DWM', 'GlazeWM', 'komorebi'],
};

// Commands that only make sense while that window manager runs. Things like
// gsettings are left out, because they work almost anywhere.
const SIGNS = {
  Hyprland: ['hyprctl', 'hyprpm', 'Hyprland', 'hyprland'], Sway: ['swaymsg', 'sway'], niri: ['niri'], i3: ['i3-msg', 'i3'], bspwm: ['bspc', 'bspwm'],
  dwm: ['dwm'], awesome: ['awesome-client', 'awesome'], Qtile: ['qtile'], xmonad: ['xmonad'], herbstluftwm: ['herbstclient'], River: ['riverctl'], LeftWM: ['leftwm', 'leftwm-command'],
  KDE: ['startplasma-wayland', 'startplasma-x11', 'kwin_wayland', 'kwin_x11', 'plasmashell', 'kquitapp5', 'kquitapp6', 'kwriteconfig5', 'kwriteconfig6'],
  GNOME: ['gnome-shell', 'gnome-session', 'gnome-extensions'], Xfce: ['startxfce4', 'xfwm4', 'xfconf-query', 'xfce4-panel'], Cinnamon: ['cinnamon'], MATE: ['marco', 'mate-panel'],
  Budgie: ['budgie-panel'], LXQt: ['startlxqt', 'lxqt-session', 'lxqt-panel'], Openbox: ['openbox'], Fluxbox: ['fluxbox', 'fluxbox-remote'], IceWM: ['icewm', 'icewmbg'], labwc: ['labwc'], Wayfire: ['wayfire'],
  GlazeWM: ['glazewm'], komorebi: ['komorebic', 'komorebi'], AeroSpace: ['aerospace'], yabai: ['yabai', 'skhd'],
};
// Systems that come with one desktop only.
const SHIPS = { omarchy: 'Hyprland', xubuntu: 'Xfce', elementary: 'Pantheon' };
const ships = (id) => SHIPS[id] ?? (/^macos(?!_9$)/.test(id) ? 'Aqua' : null); // Aqua came after Mac OS 9

/** Desktops get a DE line on the card and the others a WM line, as in fastfetch. */
export const isDesktop = (name) => [...WMS.Desktops, 'Aqua'].some((d) => d.toLowerCase() === name.toLowerCase());

/** The one the commands point to, or the one the system comes with, or null. */
export function guessWm(stats, systems = []) {
  const [best] = Object.entries(SIGNS).map(([wm, names]) => [wm, stats.count(names)]).sort((a, b) => b[1] - a[1]);
  return best[1] ? best[0] : systems.map(ships).find(Boolean) ?? null;
}

/** Keeps what the card can draw, short enough for its line. */
export const cleanWm = (s) => cleanTitle(s).slice(0, 20);
