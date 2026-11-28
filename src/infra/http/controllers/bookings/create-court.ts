import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { makeCreateCourtUseCase } from '@/domain/booking/application/use-cases/factories/make-create-court-use-case';
import { organizationAccess } from '@/infra/database';
import { httpErrorSchema } from '../../errors/types/http-error';
import { createCourtSchema } from './court-input-schema';
import { throwBookingError } from './throw-booking-error';

export function createCourtController(app: FastifyInstance) {
	app.withTypeProvider<ZodTypeProvider>().post(
		'/organizations/:organizationSlug/courts',
		{
			schema: {
				summary: 'Create court',
				tags: ['booking'],
				security: [{ bearerAuth: [] }],
				body: createCourtSchema,
				params: z.object({
					organizationSlug: z.string(),
				}),
				response: {
					201: z.null(),
					401: httpErrorSchema,
					403: httpErrorSchema,
					404: httpErrorSchema,
				},
			},
		},
		async (request, reply) => {
			const access = await organizationAccess.verify(
				await request.getUserId(),
				request.params.organizationSlug,
				true,
			);
			if (access.isLeft()) throwBookingError(access.value);

			const {
				name,
				address,
				description,
				latitude,
				longitude,
				opensAtInMinutes,
				closesAtInMinutes,
				imagesIds,
				sportIds,
				coverImageId,
				pricePerHour,
				weekDays,
			} = request.body;

			const createCourt = makeCreateCourtUseCase();

			const result = await createCourt.execute({
				organizationId: access.value.organizationId,
				name,
				description,
				address,
				latitude,
				longitude,
				opensAtInMinutes,
				closesAtInMinutes,
				coverImageId,
				imagesIds,
				sportIds,
				pricePerHour,
				weekDays,
			});

			if (result.isLeft()) throwBookingError(result.value);

			reply.status(201).send(null);
		},
	);
}
