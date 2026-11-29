import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { makeChangeBookingStatusUseCase } from '@/domain/booking/application/use-cases/factories/make-organization-operations-use-cases';
import { httpErrorSchema } from '../../errors/types/http-error';
import { throwBookingError } from './throw-booking-error';

export function changeBookingStatusController(app: FastifyInstance) {
	const routes = [
		{ url: '/bookings/:bookingId/cancel', action: 'cancel', organization: false },
		{
			url: '/organizations/:organizationSlug/bookings/:bookingId/cancel',
			action: 'cancel',
			organization: true,
		},
		{
			url: '/organizations/:organizationSlug/bookings/:bookingId/complete',
			action: 'complete',
			organization: true,
		},
	] as const;
	for (const route of routes) {
		app.withTypeProvider<ZodTypeProvider>().patch(
			route.url,
			{
				schema: {
					summary: `${route.action} ${route.organization ? 'organization' : 'customer'} booking`,
					tags: ['booking'],
					security: [{ bearerAuth: [] }],
					params: route.organization
						? z.object({ bookingId: z.uuid(), organizationSlug: z.string() })
						: z.object({ bookingId: z.uuid() }),
					response: {
						204: z.null(),
						401: httpErrorSchema,
						403: httpErrorSchema,
						404: httpErrorSchema,
						409: httpErrorSchema,
					},
				},
			},
			async (request, reply) => {
				const params = request.params as { bookingId: string; organizationSlug?: string };
				const result = await makeChangeBookingStatusUseCase().execute({
					...params,
					action: route.action,
					userId: await request.getUserId(),
				});
				if (result.isLeft()) throwBookingError(result.value);
				return reply.status(204).send(null);
			},
		);
	}
}
