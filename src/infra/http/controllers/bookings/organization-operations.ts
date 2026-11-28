import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import {
	makeGetOrganizationBookingDetailsUseCase,
	makeGetOrganizationCourtUseCase,
	makeGetOrganizationSummaryUseCase,
	makeUpdateCourtStatusUseCase,
} from '@/domain/booking/application/use-cases/factories/make-organization-operations-use-cases';
import { httpErrorSchema } from '../../errors/types/http-error';
import {
	OrganizationBookingPresenter,
	organizationBookingSchema,
} from '../../presenters/bookings/booking-presenter';
import {
	OrganizationCourtPresenter,
	organizationCourtSchema,
} from '../../presenters/bookings/organization-court-presenter';
import { throwBookingError } from './throw-booking-error';

const organizationParams = z.object({ organizationSlug: z.string() });
const courtParams = organizationParams.extend({ courtId: z.uuid() });
const errors = {
	400: httpErrorSchema,
	401: httpErrorSchema,
	403: httpErrorSchema,
	404: httpErrorSchema,
};
const security = [{ bearerAuth: [] }];
const statusCounts = z.object({
	PENDING: z.number(),
	CONFIRMED: z.number(),
	CANCELLED: z.number(),
	COMPLETED: z.number(),
});

export function organizationOperationsController(app: FastifyInstance) {
	const server = app.withTypeProvider<ZodTypeProvider>();
	server.get(
		'/organizations/:organizationSlug/summary',
		{
			schema: {
				summary: 'Get organization operational summary',
				tags: ['booking'],
				security,
				params: organizationParams,
				querystring: z.object({
					period: z.enum(['today', '7_days', '30_days']).default('30_days'),
					courtId: z.uuid().optional(),
				}),
				response: {
					200: z.object({
						bookingsByStatus: statusCounts,
						bookingsSeries: z.array(z.object({ date: z.string(), count: z.number() })),
					}),
					...errors,
				},
			},
		},
		async (request, reply) => {
			const result = await makeGetOrganizationSummaryUseCase().execute({
				...request.params,
				...request.query,
				userId: await request.getUserId(),
			});
			if (result.isLeft()) throwBookingError(result.value);
			return reply.send(result.value);
		},
	);
	server.get(
		'/organizations/:organizationSlug/bookings/:bookingId',
		{
			schema: {
				summary: 'Get organization booking details',
				tags: ['booking'],
				security,
				params: organizationParams.extend({ bookingId: z.uuid() }),
				response: { 200: organizationBookingSchema, ...errors },
			},
		},
		async (request, reply) => {
			const result = await makeGetOrganizationBookingDetailsUseCase().execute({
				...request.params,
				userId: await request.getUserId(),
			});
			if (result.isLeft()) throwBookingError(result.value);
			return reply.send(OrganizationBookingPresenter.toHTTP(result.value));
		},
	);
	server.get(
		'/organizations/:organizationSlug/courts/:courtId',
		{
			schema: {
				summary: 'Get organization court for editing',
				tags: ['booking'],
				security,
				params: courtParams,
				response: {
					200: z.object({ court: organizationCourtSchema }),
					...errors,
				},
			},
		},
		async (request, reply) => {
			const result = await makeGetOrganizationCourtUseCase().execute({
				...request.params,
				userId: await request.getUserId(),
			});
			if (result.isLeft()) throwBookingError(result.value);
			const { court, openingHours } = result.value;
			return reply.send({ court: OrganizationCourtPresenter.toHTTP(court, openingHours) });
		},
	);
	server.patch(
		'/organizations/:organizationSlug/courts/:courtId/status',
		{
			schema: {
				summary: 'Update court status',
				tags: ['booking'],
				security,
				params: courtParams,
				body: z.object({ status: z.enum(['ONLINE', 'PAUSED', 'IN_MAINTENANCE']) }),
				response: { 204: z.null(), ...errors },
			},
		},
		async (request, reply) => {
			const result = await makeUpdateCourtStatusUseCase().execute({
				...request.params,
				...request.body,
				userId: await request.getUserId(),
			});
			if (result.isLeft()) throwBookingError(result.value);
			return reply.status(204).send(null);
		},
	);
}
