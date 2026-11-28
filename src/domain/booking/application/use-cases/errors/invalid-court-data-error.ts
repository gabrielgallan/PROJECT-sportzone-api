export class InvalidCourtDataError extends Error {
	constructor(message = 'Invalid court data or image references.') {
		super(message);
	}
}
