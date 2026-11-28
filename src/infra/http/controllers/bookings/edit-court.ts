import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { makeEditCourtUseCase } from '@/domain/booking/application/use-cases/factories/make-edit-court-use-case';
import { makeGetOrganizationCourtUseCase } from '@/domain/booking/application/use-cases/factories/make-organization-operations-use-cases';
import { httpErrorSchema } from '../../errors/types/http-error';
import { editCourtSchema } from './court-input-schema';
import { throwBookingError } from './throw-booking-error';

export function editCourtController(app: FastifyInstance) {
	app.withTypeProvider<ZodTypeProvider>().put(
		'/organizations/:organizationSlug/courts/:courtId',
		{
			schema: {
				summary: 'Edit court',
				tags: ['booking'],
				security: [{ bearerAuth: [] }],
				body: editCourtSchema,
				params: z.object({
					organizationSlug: z.string(),
					courtId: z.uuid(),
				}),
				response: {
					204: z.null(),
					401: httpErrorSchema,
					403: httpErrorSchema,
					404: httpErrorSchema,
				},
			},
		},
		async (request, reply) => {
			const { courtId, organizationSlug } = request.params;
			const access = await makeGetOrganizationCourtUseCase().execute({
				userId: await request.getUserId(),
				organizationSlug,
				courtId,
				ownerOnly: true,
			});
			if (access.isLeft()) throwBookingError(access.value);
			const result = await makeEditCourtUseCase().execute({ courtId, ...request.body });

			if (result.isLeft()) throwBookingError(result.value);

			reply.status(204).send(null);
		},
	);
}
