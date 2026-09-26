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
