import dayjs from 'dayjs';
import timezone from 'dayjs/plugin/timezone.js';
import utc from 'dayjs/plugin/utc.js';

dayjs.extend(utc);
dayjs.extend(timezone);

export const BOOKING_TIMEZONE = 'America/Sao_Paulo';
export const HOUR_IN_MS = 60 * 60 * 1000;

export function bookingDay(date: Date | string) {
	return dayjs(date).tz(BOOKING_TIMEZONE).startOf('day');
}

export function calendarDay(date: string) {
	return dayjs.tz(`${date}T00:00:00`, BOOKING_TIMEZONE);
}

export function isWithinBookingWindow(start: Date, now: Date) {
	return (
		start.getTime() >= now.getTime() + HOUR_IN_MS &&
		bookingDay(start).diff(bookingDay(now), 'day') <= 90
	);
}

export function isWithinOpeningHours(
	start: Date,
	end: Date,
	opensAtInMinutes: number,
	closesAtInMinutes: number,
) {
	const day = bookingDay(start);
	const opens = day.add(opensAtInMinutes, 'minute').valueOf();
	const closes = day.add(closesAtInMinutes, 'minute').valueOf();
	const duration = end.getTime() - start.getTime();
	return (
		Number.isFinite(duration) &&
		duration > 0 &&
		duration % HOUR_IN_MS === 0 &&
		start.getTime() >= opens &&
		end.getTime() <= closes &&
		(start.getTime() - opens) % HOUR_IN_MS === 0
	);
}
