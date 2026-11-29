import { organizationAccess, repositories } from '@/infra/database';
import { ChangeBookingStatusUseCase } from '../change-booking-status';
import { GetOrganizationBookingDetailsUseCase } from '../get-organization-booking-details';
import { GetOrganizationCountsUseCase } from '../get-organization-counts';
import { GetOrganizationCourtUseCase } from '../get-organization-court';
import { GetOrganizationSummaryUseCase } from '../get-organization-summary';
import { UpdateCourtStatusUseCase } from '../update-court-status';

export function makeGetOrganizationCourtUseCase() {
	return new GetOrganizationCourtUseCase(
		organizationAccess,
		repositories.courts,
		repositories.courtOpeningHours,
	);
}

export function makeChangeBookingStatusUseCase() {
	return new ChangeBookingStatusUseCase(
		repositories.bookings,
		repositories.courts,
		organizationAccess,
	);
}

export function makeGetOrganizationCountsUseCase() {
	return new GetOrganizationCountsUseCase(organizationAccess, repositories.organizationOperations);
}

export function makeGetOrganizationSummaryUseCase() {
	return new GetOrganizationSummaryUseCase(
		organizationAccess,
		repositories.organizationOperations,
		repositories.courts,
	);
}

export function makeGetOrganizationBookingDetailsUseCase() {
	return new GetOrganizationBookingDetailsUseCase(
		organizationAccess,
		repositories.organizationOperations,
	);
}

export function makeUpdateCourtStatusUseCase() {
	return new UpdateCourtStatusUseCase(makeGetOrganizationCourtUseCase(), repositories.courts);
}
