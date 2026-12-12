const calendarDay = value => {
  const date = new Date(value);
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
};

export const localDayKey = (now = Date.now()) => calendarDay(now);

export const getRelativeDate = (timestamp, now = Date.now(), locale = "en") => {
  if (timestamp == null || !Number.isFinite(Number(timestamp))) return "";
  const difference = calendarDay(timestamp) - calendarDay(now);
  if (!Number.isFinite(difference)) return "";
  const days = Math.abs(difference);
  let unit = "day";
  let amount = difference;
  if (days >= 365) {
    unit = "year";
    amount = Math.trunc(difference / 365);
  } else if (days >= 30) {
    unit = "month";
    amount = Math.trunc(difference / 30);
  } else if (days >= 7) {
    unit = "week";
    amount = Math.trunc(difference / 7);
  }
  return new Intl.RelativeTimeFormat(locale, {
    numeric: days <= 1 ? "auto" : "always"
  }).format(amount, unit);
};
