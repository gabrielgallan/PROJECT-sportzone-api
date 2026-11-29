import { makeCourt } from 'test/unit/factories/make-court';
import { InMemoryBookingsRepository } from 'test/unit/repositories/in-memory-bookings-repository';
import { InMemoryCourtImagesRepository } from 'test/unit/repositories/in-memory-court-images-repository';
import { InMemoryCourtOpeningHoursRepository } from 'test/unit/repositories/in-memory-court-opening-hours-repository';
import { InMemoryCourtsRepository } from 'test/unit/repositories/in-memory-courts-repository';
import { InMemoryCustomersRepository } from 'test/unit/repositories/in-memory-customers-repository';
import { InMemoryImagesRepository } from 'test/unit/repositories/in-memory-images-repository';
import { UniqueEntityID } from '@/core/entities/unique-entity-id';
import { ResourceNotFoundError } from '@/core/shared/errors/resource-not-found-error';
import { Cash } from '@/core/shared/value-objects/cash';
import { left, right } from '@/core/types/either';
import { InsufficientPermissionsError } from '@/domain/identity/application/use-cases/errors/insufficient-permissions-error';
import { Booking } from '../../enterprise/entities/booking';
import { CourtImage } from '../../enterprise/entities/court-image';
import { CourtOpeningHour } from '../../enterprise/entities/court-opening-hour';
import type { OrganizationAccess } from '../access/organization-access';
import type { OrganizationOperationsRepository } from '../repositories/organization-operations-repository';
import { ChangeBookingStatusUseCase } from './change-booking-status';
import { InvalidBookingStateError } from './errors/invalid-booking-state-error';
import { InvalidCourtDataError } from './errors/invalid-court-data-error';
import { GetOrganizationBookingDetailsUseCase } from './get-organization-booking-details';
import { GetOrganizationCountsUseCase } from './get-organization-counts';
import { GetOrganizationCourtUseCase } from './get-organization-court';
import { GetOrganizationSummaryUseCase } from './get-organization-summary';
import { UpdateCourtStatusUseCase } from './update-court-status';

let courts: InMemoryCourtsRepository;
let bookings: InMemoryBookingsRepository;
let hours: InMemoryCourtOpeningHoursRepository;
let access: OrganizationAccess;
let change: ChangeBookingStatusUseCase;
let getCourt: GetOrganizationCourtUseCase;
let booking: Booking;
const request = { userId: 'owner', organizationSlug: 'org', courtId: 'court-1' };

beforeEach(async () => {
	vi.useFakeTimers();
	vi.setSystemTime(new Date('2026-11-28T12:00:00Z'));
	const images = new InMemoryImagesRepository();
	courts = new InMemoryCourtsRepository(new InMemoryCourtImagesRepository(), images);
	bookings = new InMemoryBookingsRepository(courts, new InMemoryCustomersRepository(), images);
	hours = new InMemoryCourtOpeningHoursRepository();
	access = {
		verify: vi
			.fn<OrganizationAccess['verify']>()
			.mockResolvedValue(right({ organizationId: 'org-1' })),
	};
	await courts.create(
		makeCourt(
			{
				coverImage: CourtImage.create({
					courtId: new UniqueEntityID('court-1'),
					imageId: new UniqueEntityID('cover'),
				}),
			},
			new UniqueEntityID('court-1'),
		),
	);
	await hours.createMany([
		CourtOpeningHour.create({
			courtId: 'court-1',
			weekDay: 1,
			opensAtInMinutes: 480,
			closesAtInMinutes: 1320,
		}),
	]);
	booking = Booking.create(
		{
			courtId: new UniqueEntityID('court-1'),
			customerId: new UniqueEntityID('customer'),
			startsAt: new Date('2026-11-29T13:00:00Z'),
			endsAt: new Date('2026-11-29T14:00:00Z'),
			price: Cash.fromCents(5000),
		},
		new UniqueEntityID('booking-1'),
	);
	await bookings.create(booking);
	getCourt = new GetOrganizationCourtUseCase(access, courts, hours);
	change = new ChangeBookingStatusUseCase(bookings, courts, access);
});
afterEach(() => vi.useRealTimers());

describe('Change booking status', () => {
	it('cancels a customer reservation and preserves its cancellation timestamp on retries', async () => {
		const input = { userId: 'customer', bookingId: 'booking-1', action: 'cancel' as const };
		expect((await change.execute(input)).isRight()).toBe(true);
		const timestamp = booking.cancelledAt;
		vi.advanceTimersByTime(1000);
		expect((await change.execute(input)).isRight()).toBe(true);
		expect(booking.cancelledAt).toEqual(timestamp);
	});
	it('completes after the end and accepts retries', async () => {
		vi.setSystemTime(new Date('2026-11-29T14:00:00Z'));
		const input = { ...request, bookingId: 'booking-1', action: 'complete' as const };
		expect((await change.execute(input)).isRight()).toBe(true);
		expect((await change.execute(input)).isRight()).toBe(true);
		expect(booking.status).toBe('COMPLETED');
	});
	it('rejects a missing or another customer booking', async () => {
		for (const input of [
			{ userId: 'other', bookingId: 'booking-1' },
			{ userId: 'customer', bookingId: 'missing' },
		]) {
			expect((await change.execute({ ...input, action: 'cancel' })).value).toBeInstanceOf(
				ResourceNotFoundError,
			);
		}
	});
	it('rejects organization permission failures', async () => {
		vi.mocked(access.verify).mockResolvedValue(left(new InsufficientPermissionsError()));
		expect(
			(await change.execute({ ...request, bookingId: 'booking-1', action: 'cancel' })).value,
		).toBeInstanceOf(InsufficientPermissionsError);
	});
	it('rejects a booking from a different organization', async () => {
		vi.mocked(access.verify).mockResolvedValue(right({ organizationId: 'another' }));
		expect(
			(await change.execute({ ...request, bookingId: 'booking-1', action: 'cancel' })).value,
		).toBeInstanceOf(ResourceNotFoundError);
	});
	it('rejects early completion and customer cancellation at the start', async () => {
		expect(
			(await change.execute({ ...request, bookingId: 'booking-1', action: 'complete' })).value,
		).toBeInstanceOf(InvalidBookingStateError);
		vi.setSystemTime(booking.startsAt);
		expect(
			(await change.execute({ userId: 'customer', bookingId: 'booking-1', action: 'cancel' }))
				.value,
		).toBeInstanceOf(InvalidBookingStateError);
		expect(
			(await change.execute({ ...request, bookingId: 'booking-1', action: 'cancel' })).isRight(),
		).toBe(true);
	});
	it('rejects owner cancellation at the end and completion of a cancelled booking', async () => {
		vi.setSystemTime(booking.endsAt);
		expect(
			(await change.execute({ ...request, bookingId: 'booking-1', action: 'cancel' })).value,
		).toBeInstanceOf(InvalidBookingStateError);
		booking.cancel(new Date());
		expect(
			(await change.execute({ ...request, bookingId: 'booking-1', action: 'complete' })).value,
		).toBeInstanceOf(InvalidBookingStateError);
	});
});

describe('Organization court and publication', () => {
	it('returns court and opening hours', async () => {
		const result = await getCourt.execute(request);
		expect(result.isRight()).toBe(true);
		if (result.isRight()) expect(result.value.openingHours).toHaveLength(1);
	});
	it('rejects missing and cross-organization courts', async () => {
		expect((await getCourt.execute({ ...request, courtId: 'missing' })).value).toBeInstanceOf(
			ResourceNotFoundError,
		);
		vi.mocked(access.verify).mockResolvedValue(right({ organizationId: 'another' }));
		expect((await getCourt.execute(request)).value).toBeInstanceOf(ResourceNotFoundError);
	});
	it('propagates access rejection', async () => {
		vi.mocked(access.verify).mockResolvedValue(left(new InsufficientPermissionsError()));
		expect((await getCourt.execute(request)).value).toBeInstanceOf(InsufficientPermissionsError);
	});
	it('publishes and pauses without altering bookings', async () => {
		const update = new UpdateCourtStatusUseCase(getCourt, courts);
		expect((await update.execute({ ...request, status: 'ONLINE' })).isRight()).toBe(true);
		expect((await update.execute({ ...request, status: 'PAUSED' })).isRight()).toBe(true);
		expect(booking.status).toBe('CONFIRMED');
	});
	it('rejects publishing without hours', async () => {
		hours.items = [];
		expect(
			(
				await new UpdateCourtStatusUseCase(getCourt, courts).execute({
					...request,
					status: 'ONLINE',
				})
			).value,
		).toBeInstanceOf(InvalidCourtDataError);
	});
	it('propagates missing court and access errors during status updates', async () => {
		const update = new UpdateCourtStatusUseCase(getCourt, courts);
		expect(
			(await update.execute({ ...request, courtId: 'missing', status: 'ONLINE' })).value,
		).toBeInstanceOf(ResourceNotFoundError);
		vi.mocked(access.verify).mockResolvedValue(left(new InsufficientPermissionsError()));
		expect((await update.execute({ ...request, status: 'ONLINE' })).value).toBeInstanceOf(
			InsufficientPermissionsError,
		);
	});
});

describe('Organization operations', () => {
	function makeOperations() {
		const repository: OrganizationOperationsRepository = {
			counts: vi.fn().mockResolvedValue({
				membersCount: 2,
				courtsCount: 1,
				courtsByStatus: { PENDING: 1, ONLINE: 0, PAUSED: 0, IN_MAINTENANCE: 0 },
			}),
			summary: vi.fn().mockResolvedValue({
				bookingsByStatus: { PENDING: 0, CONFIRMED: 0, COMPLETED: 0, CANCELLED: 0 },
				bookingsSeries: [],
			}),
			bookingDetails: vi.fn().mockResolvedValue({
				booking,
				court: { id: 'court-1', name: 'Court' },
				customer: { id: 'customer', email: 'customer@example.com' },
			}),
		};
		return {
			repository,
			sut: {
				counts: new GetOrganizationCountsUseCase(access, repository),
				summary: new GetOrganizationSummaryUseCase(access, repository, courts),
				bookingDetails: new GetOrganizationBookingDetailsUseCase(access, repository),
			},
		};
	}
	it('returns counts, scoped booking details and a timezone-aligned summary range', async () => {
		const { sut, repository } = makeOperations();
		expect((await sut.counts.execute(request)).isRight()).toBe(true);
		expect(
			(await sut.bookingDetails.execute({ ...request, bookingId: 'booking-1' })).isRight(),
		).toBe(true);
		expect((await sut.summary.execute({ ...request, period: '7_days' })).isRight()).toBe(true);
		expect(repository.summary).toHaveBeenCalledWith(
			'org-1',
			new Date('2026-11-22T03:00:00Z'),
			new Date('2026-11-29T03:00:00Z'),
			'court-1',
		);
	});
	it('rejects permission failures for every internal query', async () => {
		const { sut } = makeOperations();
		vi.mocked(access.verify).mockResolvedValue(left(new InsufficientPermissionsError()));
		for (const result of [
			await sut.counts.execute(request),
			await sut.summary.execute({ ...request, period: 'today' }),
			await sut.bookingDetails.execute({ ...request, bookingId: 'booking-1' }),
		]) {
			expect(result.value).toBeInstanceOf(InsufficientPermissionsError);
		}
	});
	it('rejects missing details and foreign summary court', async () => {
		const { sut, repository } = makeOperations();
		vi.mocked(repository.bookingDetails).mockResolvedValue(null);
		expect(
			(await sut.bookingDetails.execute({ ...request, bookingId: 'missing' })).value,
		).toBeInstanceOf(ResourceNotFoundError);
		expect(
			(await sut.summary.execute({ ...request, period: 'today', courtId: 'missing' })).value,
		).toBeInstanceOf(ResourceNotFoundError);
	});
});
