# Sportzone API

Backend for Sportzone, a sports court booking platform. Provides authentication, organization and member management, court availability, reservations, and reviews.

# Technologies

Built with Node.js, TypeScript, and Fastify, using Prisma for database access, Vitest for automated testing and Swagger for API documentation

<p>
  <img src="https://devicons.io/devicons/icons/nodejs-icon.svg" width="25" align="middle"/>
  &nbsp;&nbsp;
  <img src="https://devicons.io/devicons/icons/typescript-icon.svg" width="25" align="middle"/>
  &nbsp;&nbsp;
  <img src="https://devicons.io/devicons/icons/fastify-icon.svg" width="25" align="middle"/>
  &nbsp;&nbsp;
  <img src="https://devicons.io/devicons/icons/prisma.svg" width="25" align="middle"/>
  &nbsp;&nbsp;
   <img src="https://devicons.io/devicons/icons/vitest.svg" width="25" align="middle"/>
  &nbsp;&nbsp;
</p>

# Getting started

```bash
# 1. Clone the repository
git clone https://github.com/gabrielgallan/PROJECT-sportzone-api

# 2. Install dependencies
pnpm i

# 3. Create docker container with the services
docker compose up -d

# 4. Create and configure .env based on .env.example

# 5. Run prisma migrations
pnpm prisma migrate deploy

# 6. Start server
pnpm dev
```

## Running tests

```bash
# To run unit tests
pnpm test:unit

# To run e2e
pnpm test:e2e
```

# Application Preview

The API is documented with Swagger and accessible at `/reference`.

The web frontend is available at [Sportzone Web](https://github.com/gabrielgallan/PROJECT-sportzone-web).
