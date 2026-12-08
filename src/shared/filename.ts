const BAD = /[\\/:*?"<>|\u0000-\u001f]/g;

export function sanitize(s: string, max = 80): string {
  const clean = s.replace(BAD, '_').replace(/\s+/g, ' ').trim().replace(/^\.+|\.+$/g, '');
  return (clean || 'screenshot').slice(0, max).trim();
}

const p2 = (n: number) => String(n).padStart(2, '0');

export function buildFilename(template: string, title: string, url: string, now = new Date()): string {
  let host = '';
  try { host = new URL(url).hostname; } catch { /* ignore */ }
  const date = `${now.getFullYear()}-${p2(now.getMonth() + 1)}-${p2(now.getDate())}`;
  const time = `${p2(now.getHours())}-${p2(now.getMinutes())}-${p2(now.getSeconds())}`;
  const name = template
    .replace(/\{title\}/g, title)
    .replace(/\{host\}/g, host)
    .replace(/\{date\}/g, date)
    .replace(/\{time\}/g, time);
  return sanitize(name, 120);
}
