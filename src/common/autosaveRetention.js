const positiveLimit = value => {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : Infinity;
};

// Receives sessions from one autosave category. Apply daily retention before
// the overall cap so a busy day does not crowd every older day out of history.
export const getSessionsOverLimit = (sessions, { totalLimit, dailyLimit = 0 }) => {
  const overallMaximum = positiveLimit(totalLimit);
  const dailyMaximum = positiveLimit(dailyLimit);
  const newestFirst = [...sessions].sort((a, b) => b.date - a.date);
  const keptPerDay = new Map();
  let kept = 0;
  return newestFirst.filter(session => {
    const date = new Date(session.date);
    const day = Number.isNaN(date.getTime())
      ? null
      : `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
    const dailyCount = keptPerDay.get(day) || 0;
    if (kept >= overallMaximum || (day !== null && dailyCount >= dailyMaximum)) return true;
    kept++;
    if (day !== null) keptPerDay.set(day, dailyCount + 1);
    return false;
  });
};
