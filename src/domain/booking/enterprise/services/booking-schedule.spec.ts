import {
	bookingDay,
	calendarDay,
	isWithinBookingWindow,
	isWithinOpeningHours,
} from './booking-schedule';
import { isValidCourtData } from './court-validation';

it('uses Sao Paulo calendar days independently of UTC midnight', () => {
	expect(bookingDay('2026-11-29T02:30:00Z').format('YYYY-MM-DD')).toBe('2026-11-28');
	expect(calendarDay('2026-11-28').toISOString()).toBe('2026-11-28T03:00:00.000Z');
});

it('enforces inclusive one-hour and ninety-calendar-day boundaries', () => {
	const now = new Date('2026-11-28T12:00:00Z');
	expect(isWithinBookingWindow(new Date('2026-11-28T12:59:59Z'), now)).toBe(false);
	expect(isWithinBookingWindow(new Date('2026-11-28T13:00:00Z'), now)).toBe(true);
	expect(isWithinBookingWindow(calendarDay('2027-02-26').add(23, 'hour').toDate(), now)).toBe(true);
	expect(isWithinBookingWindow(calendarDay('2027-02-27').toDate(), now)).toBe(false);
});

it('requires full slots aligned to opening and never crosses closing', () => {
	const day = calendarDay('2026-11-28');
	expect(
		isWithinOpeningHours(day.add(8, 'hour').toDate(), day.add(10, 'hour').toDate(), 480, 600),
	).toBe(true);
	expect(
		isWithinOpeningHours(
			day.add(510, 'minute').toDate(),
			day.add(570, 'minute').toDate(),
			480,
			600,
		),
	).toBe(false);
	expect(
		isWithinOpeningHours(day.add(9, 'hour').toDate(), day.add(11, 'hour').toDate(), 480, 600),
	).toBe(false);
});

it('validates partial court updates without requiring unrelated fields', () => {
	expect(isValidCourtData({ pricePerHour: 0 })).toBe(true);
	for (const value of [
		{ pricePerHour: -1 },
		{ latitude: 91 },
		{ longitude: NaN },
		{ opensAtInMinutes: 480 },
		{ opensAtInMinutes: 480, closesAtInMinutes: 600, weekDays: [1, 1] },
	])
		expect(isValidCourtData(value)).toBe(false);
});
