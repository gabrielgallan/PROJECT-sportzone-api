import { InMemoryBookingsRepository } from 'test/unit/repositories/in-memory-bookings-repository';
import { InMemoryCourtImagesRepository } from 'test/unit/repositories/in-memory-court-images-repository';
import { InMemoryCourtsRepository } from 'test/unit/repositories/in-memory-courts-repository';
import { InMemoryCustomersRepository } from 'test/unit/repositories/in-memory-customers-repository';
import { InMemoryImagesRepository } from 'test/unit/repositories/in-memory-images-repository';
import { UniqueEntityID } from '@/core/entities/unique-entity-id';
import { ResourceNotFoundError } from '@/core/shared/errors/resource-not-found-error';
import { Cash } from '@/core/shared/value-objects/cash';
import { Booking } from '../../enterprise/entities/booking';
import { Court } from '../../enterprise/entities/court';
import { CourtImage } from '../../enterprise/entities/court-image';
import { CourtImagesList } from '../../enterprise/entities/court-images-list';
import { Image } from '../../enterprise/entities/image';
import { GetBookingDetailsUseCase } from './get-booking-details';

let bookingsRepository: InMemoryBookingsRepository;
let courtsRepository: InMemoryCourtsRepository;
let courtImagesRepository: InMemoryCourtImagesRepository;
let imagesRepository: InMemoryImagesRepository;

let sut: GetBookingDetailsUseCase;

describe('Get booking details use case', () => {
	beforeEach(() => {
		courtImagesRepository = new InMemoryCourtImagesRepository();
		imagesRepository = new InMemoryImagesRepository();
		courtsRepository = new InMemoryCourtsRepository(courtImagesRepository, imagesRepository);
		bookingsRepository = new InMemoryBookingsRepository(
			courtsRepository,
			new InMemoryCustomersRepository(),
			imagesRepository,
		);

		sut = new GetBookingDetailsUseCase(bookingsRepository);
	});

	it('should be able to get booking details', async () => {
		await imagesRepository.create(
			Image.create(
				{
					title: 'Court cover',
					url: 'https://example.com/cover.jpg',
				},
				new UniqueEntityID('image-1'),
			),
		);

		await courtsRepository.create(
			Court.create(
				{
					organizationId: new UniqueEntityID('org-1'),
					name: 'Court 1',
					coverImage: CourtImage.create({
						courtId: new UniqueEntityID('court-1'),
						imageId: new UniqueEntityID('image-1'),
					}),
					address: 'Street 1',
					latitude: -23.4567,
					longitude: -46.4567,
					pricePerHour: Cash.fromCents(3000),
					images: new CourtImagesList([]),
				},
				new UniqueEntityID('court-1'),
			),
		);

		await bookingsRepository.create(
			Booking.create(
				{
					courtId: new UniqueEntityID('court-1'),
					customerId: new UniqueEntityID('user-1'),
					startsAt: new Date('2026-06-12T10:00:00.000Z'),
					endsAt: new Date('2026-06-12T11:00:00.000Z'),
					price: Cash.fromCents(3000),
				},
				new UniqueEntityID('booking-1'),
			),
		);

		const result = await sut.execute({ userId: 'user-1', bookingId: 'booking-1' });

		expect(result.isRight()).toBe(true);

		if (result.isRight()) {
			expect(result.value.booking.booking.id.toString()).toBe('booking-1');
			expect(result.value.booking.booking.customerId.toString()).toBe('user-1');
			expect(result.value.booking.court.id).toBe('court-1');
			expect(result.value.booking.court.name).toBe('Court 1');
			expect(result.value.booking.court.address).toBe('Street 1');
			expect(result.value.booking.court.coverImage?.id.toString()).toBe('image-1');
			expect(result.value.booking.court.coverImage?.title).toBe('Court cover');
			expect(result.value.booking.court.coverImage?.url).toBe('https://example.com/cover.jpg');
		}
	});

	it('should not be able to get details from a non-existing booking', async () => {
		const result = await sut.execute({ userId: 'user-1', bookingId: 'non-existing-booking-id' });

		expect(result.isLeft()).toBe(true);
		expect(result.value).toBeInstanceOf(ResourceNotFoundError);
	});
});
