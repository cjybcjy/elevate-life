import { getChinaWorkingDay } from './china-work-calendar';

export const workdayFrequencyLabels = {
  weekdays: '每个工作日',
  'us-workdays': '美国法定工作日',
  'us-trading-days': '美股交易日',
  'china-workdays': '中国法定工作日',
} as const;

type WorkdayFrequency = keyof typeof workdayFrequencyLabels;

// Full-day closures only. Early closes are trading days.
// https://www.nyse.com/trade/hours-calendars
const usMarketClosures: Partial<Record<number, readonly string[]>> = {
  2026: ['01-01', '01-19', '02-16', '04-03', '05-25', '06-19', '07-03', '09-07', '11-26', '12-25'],
  2027: ['01-01', '01-18', '02-15', '03-26', '05-31', '06-18', '07-05', '09-06', '11-25', '12-24'],
  2028: ['01-17', '02-21', '04-14', '05-29', '06-19', '07-04', '09-04', '11-23', '12-25'],
};

export function isWorkdayFrequency(frequency: string): frequency is WorkdayFrequency {
  return Object.hasOwn(workdayFrequencyLabels, frequency);
}

// Nationwide federal holidays and their observed dates for a Monday–Friday schedule.
// https://www.opm.gov/policy-data-oversight/pay-leave/federal-holidays/
function isUsFederalHoliday(date: Date) {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const day = date.getUTCDate();
  const weekday = date.getUTCDay();

  if (weekday === 1) {
    if ((month === 0 || month === 1) && day >= 15 && day <= 21) return true;
    if (month === 4 && day >= 25) return true;
    if (month === 8 && day <= 7) return true;
    if (month === 9 && day >= 8 && day <= 14) return true;
  }
  if (month === 10 && weekday === 4 && day >= 22 && day <= 28) return true;

  const fixedHolidays = [[0, 1], [6, 4], [10, 11], [11, 25], [12, 1]];
  if (year >= 2021) fixedHolidays.push([5, 19]);

  return fixedHolidays.some(([holidayMonth, holidayDay]) => {
    const observed = new Date(Date.UTC(year, holidayMonth, holidayDay));
    const holidayWeekday = observed.getUTCDay();
    if (holidayWeekday === 6) observed.setUTCDate(observed.getUTCDate() - 1);
    if (holidayWeekday === 0) observed.setUTCDate(observed.getUTCDate() + 1);
    return observed.getUTCMonth() === month
      && observed.getUTCDate() === day
      && observed.getUTCFullYear() === year;
  });
}

export function getWorkday(date: Date, frequency: WorkdayFrequency): boolean | null {
  if (frequency === 'china-workdays') return getChinaWorkingDay(date);
  const weekday = date.getUTCDay();
  if (frequency === 'us-trading-days') {
    const holidays = usMarketClosures[date.getUTCFullYear()];
    if (!holidays) return null;
    return weekday > 0 && weekday < 6 && !holidays.includes(date.toISOString().slice(5, 10));
  }
  if (weekday === 0 || weekday === 6) return false;
  return frequency !== 'us-workdays' || !isUsFederalHoliday(date);
}

export function moveToWorkday(date: Date, frequency: WorkdayFrequency, offset: -1 | 0 | 1 = 0) {
  const next = new Date(date);
  next.setUTCHours(0, 0, 0, 0);
  next.setUTCDate(next.getUTCDate() + offset);
  // Keep the first unpublished date pending until its calendar is available.
  while (getWorkday(next, frequency) === false) {
    next.setUTCDate(next.getUTCDate() + (offset === -1 ? -1 : 1));
  }
  return next;
}

export function localCalendarDate(date: Date) {
  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
}

export function isRecurringDue(dueDate: Date, frequency: string, now: Date, today: Date) {
  if (!isWorkdayFrequency(frequency)) return dueDate <= now;
  if (frequency === 'us-trading-days') {
    const firstSession = moveToWorkday(dueDate, frequency);
    return firstSession <= today && getWorkday(firstSession, frequency) === true;
  }
  return dueDate <= today
    && getWorkday(today, frequency) === true
    && getWorkday(dueDate, frequency) !== null;
}
