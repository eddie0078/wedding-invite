import type { PublicInvitation } from '@wedding/shared';

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function foldIcsLine(line: string): string {
  // RFC 5545 Section 3.1: fold lines longer than 75 octets
  const maxLen = 75;
  if (line.length <= maxLen) return line;
  const chunks: string[] = [];
  let offset = 0;
  while (offset < line.length) {
    const limit = offset === 0 ? maxLen : maxLen - 1;
    chunks.push((offset === 0 ? '' : ' ') + line.slice(offset, offset + limit));
    offset += limit;
  }
  return chunks.join('\r\n');
}

function formatUtcStamp(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

function parseDateParts(dateStr: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function parseTimeParts(timeStr: string): { hour: number; minute: number } | null {
  const trimmed = timeStr.trim();
  if (!trimmed) return null;

  // 24-hour HH:MM
  const match24 = /^(\d{1,2}):(\d{2})$/.exec(trimmed);
  if (match24) {
    const hour = Number(match24[1]);
    const minute = Number(match24[2]);
    if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
      return { hour, minute };
    }
  }

  // 12-hour H:MM AM/PM
  const match12 = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(trimmed);
  if (match12) {
    let hour = Number(match12[1]);
    const minute = Number(match12[2]);
    const period = match12[3].toUpperCase();
    if (hour >= 1 && hour <= 12 && minute >= 0 && minute <= 59) {
      if (period === 'PM' && hour !== 12) hour += 12;
      if (period === 'AM' && hour === 12) hour = 0;
      return { hour, minute };
    }
  }

  return null;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function generateIcs(invitation: PublicInvitation): string {
  const summary = `${invitation.partner1Name} & ${invitation.partner2Name}'s Wedding`;
  const locationParts = [invitation.venueName, invitation.venueAddress].filter(Boolean);
  const location = locationParts.join(', ');

  const descLines: string[] = [];
  if (invitation.tagline) {
    descLines.push(invitation.tagline);
  }
  if (invitation.schedule.length > 0) {
    descLines.push('');
    descLines.push('Schedule:');
    for (const evt of invitation.schedule) {
      const bits = [evt.time, evt.title, evt.venueName ? `(${evt.venueName})` : ''].filter(Boolean);
      descLines.push(`- ${bits.join(' ')}`);
    }
  }
  if (invitation.dressCode) {
    descLines.push('');
    descLines.push(`Dress Code: ${invitation.dressCode}`);
  }
  if (invitation.venueMapUrl) {
    descLines.push('');
    descLines.push(`Map: ${invitation.venueMapUrl}`);
  }
  const description = descLines.join('\n').trim() || `Join us to celebrate ${summary}.`;

  const dateParts = parseDateParts(invitation.weddingDate);
  const timeParts = parseTimeParts(invitation.weddingTime);

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Cinematic Wedding Invitations//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${invitation.id}@wedding-invite.local`,
    `DTSTAMP:${formatUtcStamp(new Date())}`,
  ];

  if (dateParts && timeParts) {
    const startLocal = `${dateParts.year}${pad2(dateParts.month)}${pad2(dateParts.day)}T${pad2(timeParts.hour)}${pad2(timeParts.minute)}00`;
    // Default 5-hour celebration duration
    const endDateObj = new Date(
      Date.UTC(dateParts.year, dateParts.month - 1, dateParts.day, timeParts.hour + 5, timeParts.minute),
    );
    const endLocal = `${endDateObj.getUTCFullYear()}${pad2(endDateObj.getUTCMonth() + 1)}${pad2(endDateObj.getUTCDate())}T${pad2(endDateObj.getUTCHours())}${pad2(endDateObj.getUTCMinutes())}00`;

    if (invitation.timezone) {
      lines.push(`DTSTART;TZID=${escapeIcsText(invitation.timezone)}:${startLocal}`);
      lines.push(`DTEND;TZID=${escapeIcsText(invitation.timezone)}:${endLocal}`);
    } else {
      lines.push(`DTSTART:${startLocal}`);
      lines.push(`DTEND:${endLocal}`);
    }
  } else if (dateParts) {
    const startDay = `${dateParts.year}${pad2(dateParts.month)}${pad2(dateParts.day)}`;
    const nextDayObj = new Date(Date.UTC(dateParts.year, dateParts.month - 1, dateParts.day + 1));
    const endDay = `${nextDayObj.getUTCFullYear()}${pad2(nextDayObj.getUTCMonth() + 1)}${pad2(nextDayObj.getUTCDate())}`;
    lines.push(`DTSTART;VALUE=DATE:${startDay}`);
    lines.push(`DTEND;VALUE=DATE:${endDay}`);
  } else {
    // Fallback to today if weddingDate not yet set
    const now = new Date();
    const startDay = `${now.getUTCFullYear()}${pad2(now.getUTCMonth() + 1)}${pad2(now.getUTCDate())}`;
    const nextDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
    const endDay = `${nextDay.getUTCFullYear()}${pad2(nextDay.getUTCMonth() + 1)}${pad2(nextDay.getUTCDate())}`;
    lines.push(`DTSTART;VALUE=DATE:${startDay}`);
    lines.push(`DTEND;VALUE=DATE:${endDay}`);
  }

  lines.push(`SUMMARY:${escapeIcsText(summary)}`);
  if (location) {
    lines.push(`LOCATION:${escapeIcsText(location)}`);
  }
  lines.push(`DESCRIPTION:${escapeIcsText(description)}`);
  if (invitation.venueMapUrl) {
    lines.push(`URL:${invitation.venueMapUrl}`);
  }

  lines.push('END:VEVENT');
  lines.push('END:VCALENDAR');

  return lines.map(foldIcsLine).join('\r\n') + '\r\n';
}
