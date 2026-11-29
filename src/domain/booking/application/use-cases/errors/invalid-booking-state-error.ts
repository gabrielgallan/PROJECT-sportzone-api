export class InvalidBookingStateError extends Error {
	constructor(message = 'This booking cannot be changed in its current state or time.') {
		super(message);
	}
}
