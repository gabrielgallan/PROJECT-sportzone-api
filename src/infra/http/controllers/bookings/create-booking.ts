import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { makeCreateBookingUseCase } from '@/domain/booking/application/use-cases/factories/make-create-booking-use-case';
import { httpErrorSchema } from '../../errors/types/http-error';
import { throwBookingError } from './throw-booking-error';

export function createBookingController(app: FastifyInstance) {
	app.withTypeProvider<ZodTypeProvider>().post(
		'/courts/:courtId/bookings',
		{
			schema: {
				summary: 'Create booking',
				tags: ['booking'],
				security: [{ bearerAuth: [] }],
				body: z
					.object({
						startDate: z.coerce.date(),
						endDate: z.coerce.date(),
					})
					.refine((data) => data.endDate > data.startDate, {
						message: 'endDate must be after startDate',
						path: ['endDate'],
					}),
				params: z.object({
					courtId: z.string(),
				}),
				response: {
					201: z.object({ bookingId: z.string() }),
					400: httpErrorSchema,
					401: httpErrorSchema,
					409: httpErrorSchema,
					404: httpErrorSchema,
				},
			},
		},
		async (request, reply) => {
			const userId = await request.getUserId();

			const { courtId } = request.params;

			const { startDate, endDate } = request.body;

			const createBooking = makeCreateBookingUseCase();

			const result = await createBooking.execute({
				userId,
				courtId,
				startDate,
				endDate,
			});

			if (result.isLeft()) throwBookingError(result.value);
			reply.status(201).send({ bookingId: result.value.booking.id.toString() });
		},
	);
}
