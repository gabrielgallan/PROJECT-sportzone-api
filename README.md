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

<p align="center">
  <img width="49%" alt="Discover courts" src="https://github.com/user-attachments/assets/d05fcc79-cd7d-4521-a418-9708ca7976da" />
  <img width="49%" alt="Court page" src="https://github.com/user-attachments/assets/655b0f76-d168-45c6-bed5-06496fad77ff" />
</p>

<p align="center">
  <img width="49%" alt="Dashboard" src="https://github.com/user-attachments/assets/c99bd837-cc49-433c-b95c-c2b7ad75baca" />
  <img width="49%" alt="Members mamagement" src="https://github.com/user-attachments/assets/1366118f-cb0a-4cfe-9b24-31e1b05e7f5f" />
</p>
