import { z } from 'zod';
import type { Court } from '@/domain/booking/enterprise/entities/court';
import type { CourtOpeningHour } from '@/domain/booking/enterprise/entities/court-opening-hour';

export const organizationCourtSchema = z.object({
	id: z.string(),
	organizationId: z.string(),
	name: z.string(),
	description: z.string().nullable(),
	status: z.enum(['PENDING', 'ONLINE', 'PAUSED', 'IN_MAINTENANCE']),
	address: z.string(),
	latitude: z.number(),
	longitude: z.number(),
	pricePerHour: z.number(),
	coverImageId: z.string().nullable(),
	imagesIds: z.array(z.string()),
	sportIds: z.array(z.string()),
	openingHours: z.array(
		z.object({ weekDay: z.number(), opensAtInMinutes: z.number(), closesAtInMinutes: z.number() }),
	),
});

export class OrganizationCourtPresenter {
	static toHTTP(
		court: Court,
		openingHours: CourtOpeningHour[],
	): z.infer<typeof organizationCourtSchema> {
		return {
			id: court.id.toString(),
			organizationId: court.organizationId.toString(),
			name: court.name,
			description: court.description ?? null,
			status: court.status,
			address: court.address,
			latitude: court.latitude,
			longitude: court.longitude,
			pricePerHour: court.pricePerHour.toCents(),
			coverImageId: court.coverImage?.imageId.toString() ?? null,
			imagesIds: court.images.getItems().map((item) => item.imageId.toString()),
			sportIds: court.sports.getItems().map((item) => item.sportId.toString()),
			openingHours: openingHours.map((item) => ({
				weekDay: item.weekDay,
				opensAtInMinutes: item.opensAtInMinutes,
				closesAtInMinutes: item.closesAtInMinutes,
			})),
		};
	}
}
