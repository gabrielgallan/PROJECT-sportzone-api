import type { FastifyInstance } from 'fastify';
import fastifyPlugin from 'fastify-plugin';
import { organizationAccess, services } from '../database';
import { throwBookingError } from '../http/controllers/bookings/throw-booking-error';
import { BadRequestError } from '../http/errors/bad-request-error';
import { NotFoundError } from '../http/errors/not-found-error';
import { UnauthorizedError } from '../http/errors/unauthorized-error';
import { GithubOAuthProvider } from './providers/github-oauth-provider';
import { GoogleOAuthProvider } from './providers/google-oauth-provider';

const authPlugin = fastifyPlugin(async (app: FastifyInstance) => {
	app.addHook('preHandler', async (request, _reply) => {
		request.getUserId = async () => {
			try {
				const { sub } = await request.jwtVerify<{ sub: string }>();

				if (!sub) throw new UnauthorizedError();
				return sub;
			} catch {
				throw new UnauthorizedError('Invalid auth token');
			}
		};
	});

	app.addHook('preHandler', async (request, _reply) => {
		request.getOrganizationBySlug = async () => {
			const { organizationSlug } = request.params as { organizationSlug: string | undefined };

			if (!organizationSlug) {
				throw new BadRequestError('Organization slug is missing');
			}

			const access = await organizationAccess.verify(await request.getUserId(), organizationSlug);
			if (access.isLeft()) throwBookingError(access.value);
			const organization = await services.prisma.organization.findUnique({
				where: {
					slug: organizationSlug,
				},
			});

			if (!organization) {
				throw new NotFoundError('Organization not found');
			}

			return organization;
		};
	});
});

const providers = {
	github: new GithubOAuthProvider(),
	google: new GoogleOAuthProvider(),
};

const plugins = {
	authPlugin,
};

export { plugins, providers };
