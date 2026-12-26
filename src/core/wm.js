// Window managers: the ones to pick from, and a guess from the history.
import { cleanTitle } from './persona.js';

/** Spelled the way fastfetch prints them. */
export const WMS = {
  Tiling: ['Hyprland', 'Sway', 'niri', 'i3', 'bspwm', 'dwm', 'awesome', 'Qtile', 'xmonad', 'herbstluftwm', 'River', 'LeftWM'],
  Desktops: ['KWin', 'Mutter', 'Xfwm4', 'Muffin', 'Marco', 'COSMIC', 'Gala', 'Enlightenment'],
  Floating: ['Openbox', 'Fluxbox', 'IceWM', 'labwc', 'Wayfire', 'Window Maker'],
  'Windows and macOS': ['DWM', 'GlazeWM', 'komorebi', 'AeroSpace', 'yabai'],
};

// Commands that only make sense while that window manager runs. Things like
// gsettings are left out, because they work almost anywhere.
const SIGNS = {
  Hyprland: ['hyprctl', 'hyprpm', 'Hyprland', 'hyprland'], Sway: ['swaymsg', 'sway'], niri: ['niri'], i3: ['i3-msg', 'i3'], bspwm: ['bspc', 'bspwm'],
  dwm: ['dwm'], awesome: ['awesome-client', 'awesome'], Qtile: ['qtile'], xmonad: ['xmonad'], herbstluftwm: ['herbstclient'], River: ['riverctl'], LeftWM: ['leftwm', 'leftwm-command'],
  KWin: ['kwin_wayland', 'kwin_x11', 'plasmashell', 'kquitapp5', 'kquitapp6', 'kwriteconfig5', 'kwriteconfig6'], Mutter: ['gnome-shell', 'gnome-extensions'], Xfwm4: ['xfwm4', 'xfconf-query', 'xfce4-panel'],
  Muffin: ['cinnamon'], Marco: ['marco'], Openbox: ['openbox'], Fluxbox: ['fluxbox', 'fluxbox-remote'], IceWM: ['icewm', 'icewmbg'], labwc: ['labwc'], Wayfire: ['wayfire'],
  GlazeWM: ['glazewm'], komorebi: ['komorebic', 'komorebi'], AeroSpace: ['aerospace'], yabai: ['yabai'],
};
// Systems that come with one desktop only.
const SHIPS = { omarchy: 'Hyprland', xubuntu: 'Xfwm4', elementary: 'Gala' };

/** The one the commands point to, or the one the system comes with, or null. */
export function guessWm(stats, systems = []) {
  const [best] = Object.entries(SIGNS).map(([wm, names]) => [wm, stats.count(names)]).sort((a, b) => b[1] - a[1]);
  return best[1] ? best[0] : systems.map((id) => SHIPS[id]).find(Boolean) ?? null;
}

/** Keeps what the card can draw, short enough for its line. */
export const cleanWm = (s) => cleanTitle(s).slice(0, 20);
