/**
 * Date utility functions for MAPA scheduling and availability
 */

export function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDateBR(dateStr?: string): string {
  if (!dateStr) return '';
  const clean = dateStr.split('T')[0];
  const parts = clean.split('-');
  if (parts.length !== 3) return dateStr;
  const [year, month, day] = parts;
  return `${day}/${month}/${year}`;
}

export function getDaysDiff(targetDateStr: string, fromDateStr = getTodayDateString()): number {
  const t = new Date(targetDateStr).getTime();
  const f = new Date(fromDateStr).getTime();
  const diffMs = t - f;
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

export function isDateToday(dateStr?: string): boolean {
  if (!dateStr) return false;
  return dateStr.split('T')[0] === getTodayDateString();
}

export function isDateFuture(dateStr?: string): boolean {
  if (!dateStr) return false;
  return dateStr.split('T')[0] > getTodayDateString();
}

export function isDatePast(dateStr?: string): boolean {
  if (!dateStr) return false;
  return dateStr.split('T')[0] < getTodayDateString();
}

export function parseLocalDate(dateStr: string): Date {
  const parts = dateStr.split('T')[0].split('-').map(Number);
  return new Date(parts[0], parts[1] - 1, parts[2] || 1, 12, 0, 0);
}

export function getWeekdayName(dateStr: string): string {
  if (!dateStr) return '';
  const d = parseLocalDate(dateStr);
  const names = [
    'Domingo',
    'Segunda-feira',
    'Terça-feira',
    'Quarta-feira',
    'Quinta-feira',
    'Sexta-feira',
    'Sábado',
  ];
  return names[d.getDay()] || '';
}

export function getWeekdayShort(dateStr: string): string {
  if (!dateStr) return '';
  const d = parseLocalDate(dateStr);
  const names = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  return names[d.getDay()] || '';
}

export function formatFullDateBR(dateStr?: string): string {
  if (!dateStr) return '';
  const d = parseLocalDate(dateStr);
  const weekdays = [
    'Domingo',
    'Segunda-feira',
    'Terça-feira',
    'Quarta-feira',
    'Quinta-feira',
    'Sexta-feira',
    'Sábado',
  ];
  const months = [
    'Janeiro',
    'Fevereiro',
    'Março',
    'Abril',
    'Maio',
    'Junho',
    'Julho',
    'Agosto',
    'Setembro',
    'Outubro',
    'Novembro',
    'Dezembro',
  ];
  return `${weekdays[d.getDay()]}, ${String(d.getDate()).padStart(2, '0')} de ${months[d.getMonth()]} de ${d.getFullYear()}`;
}

export function formatWeekdayDateShort(dateStr?: string): string {
  if (!dateStr) return '';
  const d = parseLocalDate(dateStr);
  const weekdays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${weekdays[d.getDay()]}, ${day}/${month}`;
}

export function getWeekRangeForDate(dateStr?: string): string {
  if (!dateStr) return '';
  const d = parseLocalDate(dateStr);
  const day = d.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(d);
  monday.setDate(d.getDate() + diffToMonday);
  const friday = new Date(monday);
  friday.setDate(monday.getDate() + 4);

  const mDay = String(monday.getDate()).padStart(2, '0');
  const mMonth = String(monday.getMonth() + 1).padStart(2, '0');
  const fDay = String(friday.getDate()).padStart(2, '0');
  const fMonth = String(friday.getMonth() + 1).padStart(2, '0');
  const fYear = friday.getFullYear();

  const firstDayOfYear = new Date(d.getFullYear(), 0, 1);
  const pastDaysOfYear = (d.getTime() - firstDayOfYear.getTime()) / 86400000;
  const weekNum = Math.ceil((pastDaysOfYear + firstDayOfYear.getDay() + 1) / 7);

  return `Semana ${weekNum} (${mDay}/${mMonth} a ${fDay}/${fMonth}/${fYear})`;
}

export function shiftDateDays(dateStr: string, days: number): string {
  if (!dateStr) return getTodayDateString();
  const d = parseLocalDate(dateStr);
  d.setDate(d.getDate() + days);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getCurrentYearMonth(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function getCurrentMonthNameBR(): string {
  const months = [
    'Janeiro',
    'Fevereiro',
    'Março',
    'Abril',
    'Maio',
    'Junho',
    'Julho',
    'Agosto',
    'Setembro',
    'Outubro',
    'Novembro',
    'Dezembro',
  ];
  const now = new Date();
  return `${months[now.getMonth()]} de ${now.getFullYear()}`;
}

export function isDateInCurrentMonth(dateStr?: string): boolean {
  if (!dateStr) return false;
  const ym = dateStr.split('T')[0].substring(0, 7);
  return ym === getCurrentYearMonth();
}

export function isDateInPastMonth(dateStr?: string): boolean {
  if (!dateStr) return false;
  const ym = dateStr.split('T')[0].substring(0, 7);
  return ym < getCurrentYearMonth();
}

export function getMonthYearNameBR(dateStr?: string): string {
  if (!dateStr) return '';
  const d = parseLocalDate(dateStr);
  const months = [
    'Janeiro',
    'Fevereiro',
    'Março',
    'Abril',
    'Maio',
    'Junho',
    'Julho',
    'Agosto',
    'Setembro',
    'Outubro',
    'Novembro',
    'Dezembro',
  ];
  return `${months[d.getMonth()]} de ${d.getFullYear()}`;
}

