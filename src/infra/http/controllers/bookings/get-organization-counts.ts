import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { makeGetOrganizationCountsUseCase } from '@/domain/booking/application/use-cases/factories/make-organization-operations-use-cases';
import { httpErrorSchema } from '../../errors/types/http-error';
import { throwBookingError } from './throw-booking-error';

export function getOrganizationCountsController(app: FastifyInstance) {
	app.withTypeProvider<ZodTypeProvider>().get(
		'/organizations/:organizationSlug',
		{
			schema: {
				summary: 'Get organization counts',
				tags: ['booking'],
				security: [{ bearerAuth: [] }],
				params: z.object({ organizationSlug: z.string() }),
				response: {
					200: z.object({
						membersCount: z.number(),
						courtsCount: z.number(),
						courtsByStatus: z.object({
							ONLINE: z.number(),
							PAUSED: z.number(),
							PENDING: z.number(),
							IN_MAINTENANCE: z.number(),
						}),
					}),
					401: httpErrorSchema,
					403: httpErrorSchema,
					404: httpErrorSchema,
				},
			},
		},
		async (request, reply) => {
			const result = await makeGetOrganizationCountsUseCase().execute({
				...request.params,
				userId: await request.getUserId(),
			});
			if (result.isLeft()) throwBookingError(result.value);
			return reply.send(result.value);
		},
	);
}
