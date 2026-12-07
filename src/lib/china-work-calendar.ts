const annualCalendars: Readonly<Partial<Record<number, {
  holidays: readonly (readonly [firstDay: string, lastDay: string])[];
  makeupWorkdays: readonly string[];
}>>> = {
  // 国办发明电〔2023〕7号 https://app.www.gov.cn/govdata/gov/202310/25/508678/article.html
  2024: {
    holidays: [
      ['01-01', '01-01'], ['02-10', '02-17'], ['04-04', '04-06'], ['05-01', '05-05'],
      ['06-10', '06-10'], ['09-15', '09-17'], ['10-01', '10-07'],
    ],
    makeupWorkdays: ['02-04', '02-18', '04-07', '04-28', '05-11', '09-14', '09-29', '10-12'],
  },
  // 国办发明电〔2024〕12号 https://www.gov.cn/zhengce/zhengceku/202411/content_6986383.htm
  2025: {
    holidays: [
      ['01-01', '01-01'], ['01-28', '02-04'], ['04-04', '04-06'],
      ['05-01', '05-05'], ['05-31', '06-02'], ['10-01', '10-08'],
    ],
    makeupWorkdays: ['01-26', '02-08', '04-27', '09-28', '10-11'],
  },
  // 国办发明电〔2025〕7号 https://www.gov.cn/zhengce/zhengceku/202511/content_7047091.htm
  2026: {
    holidays: [
      ['01-01', '01-03'], ['02-15', '02-23'], ['04-04', '04-06'], ['05-01', '05-05'],
      ['06-19', '06-21'], ['09-25', '09-27'], ['10-01', '10-07'],
    ],
    makeupWorkdays: ['01-04', '02-14', '02-28', '05-09', '09-20', '10-10'],
  },
  // 国办发明电〔2026〕10号 https://www.gov.cn/zhengce/content/202611/content_7085101.htm
  2027: {
    holidays: [
      ['01-01', '01-03'], ['02-05', '02-13'], ['04-03', '04-05'], ['05-01', '05-05'],
      ['06-09', '06-09'], ['09-15', '09-15'], ['10-01', '10-07'],
    ],
    makeupWorkdays: ['01-31', '02-14', '05-08', '09-26', '10-09'],
  },
};

// Use UTC calendar dates, matching stored recurring-rule dates.
export function getChinaWorkingDay(date: Date): boolean | null {
  const calendar = annualCalendars[date.getUTCFullYear()];
  if (!calendar) return null;

  const monthDay = date.toISOString().slice(5, 10);
  if (calendar.makeupWorkdays.includes(monthDay)) return true;
  const weekday = date.getUTCDay();
  return weekday >= 1 && weekday <= 5
    && !calendar.holidays.some(([firstDay, lastDay]) => firstDay <= monthDay && monthDay <= lastDay);
}
