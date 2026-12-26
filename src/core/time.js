// When things happened, in the visitor's own time zone.

/** Year, day number, minute of the day and weekday of a command, worked out once. */
export function moment(command) {
  if (command.t === null) return null;
  if (command.w) return command.w;
  const d = new Date(command.t * 1000);
  const day = Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); // immune to clock changes
  return (command.w = { year: d.getFullYear(), day, minute: d.getHours() * 60 + d.getMinutes() });
}

const DAWN = 6 * 60; // the night belongs to the day before, until six

/** Collects moments one by one, then sums them up. */
export class Clock {
  hours = Array(24).fill(0);
  days = new Set();
  count = 0;
  weekend = 0;
  latest = null;

  add(when, name) {
    this.count++;
    this.hours[Math.floor(when.minute / 60)]++;
    this.days.add(when.day);
    if ([0, 6].includes((when.day + 4) % 7)) this.weekend++;
    const late = (when.minute - DAWN + 1440) % 1440;
    if (!this.latest || late > this.latest.late) this.latest = { late, ...when, name };
  }

  /** @param {(name: string) => boolean} showable may this command be named on the card? */
  summary(showable) {
    if (!this.count) return null;
    const { hours, days, count, latest } = this;
    const peak = hours.indexOf(Math.max(...hours));
    const share = (from, to) => hours.slice(from, to).reduce((a, b) => a + b, 0) / count;
    let [streak, run, before] = [0, 0, null];
    for (const day of [...days].sort((a, b) => a - b)) {
      run = day - 1 === before ? run + 1 : 1;
      streak = Math.max(streak, run);
      before = day;
    }
    return {
      hours, peak, streak,
      activeDays: days.size,
      perDay: Math.round(count / days.size),
      latest: { minute: latest.minute, day: latest.day, name: latest.name && showable(latest.name) ? latest.name : null },
      night: share(0, 5), dawn: share(5, 8), weekend: this.weekend / count,
    };
  }
}

export const clockText = (minute) => `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
/** "12 Mar" for a day number from moment(). */
export const dayText = (day) => new Date(day * 864e5).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
