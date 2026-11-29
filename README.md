# Sportzone — API MVP

API TypeScript/Fastify com Prisma/PostgreSQL, DDD e Clean Architecture. Fonte do escopo: `../mvp/plans/README.md` e planos 01–04. Os READMEs descrevem a implementação; não substituem as evidências de execução registradas nos planos.

## Executar

Requer Node.js 22.12+, pnpm e PostgreSQL. Nesta pasta:

1. Executar `pnpm install` e copiar `.env.example` para `.env`.
2. Configurar banco, chaves JWT e provedores descritos abaixo. Nunca versionar `.env` ou chaves reais.
3. Gerar o cliente Prisma: `pnpm exec prisma generate`.
4. Conferir o destino de `DATABASE_URL` e aplicar explicitamente `pnpm exec prisma migrate deploy`.
5. Provisionar o catálogo idempotente: `pnpm exec prisma db seed`.
6. Executar `pnpm dev`; para produção, `pnpm build` e `pnpm start`.

Porta padrão: 3000. Documentação em `/reference`; OpenAPI em `/reference/openapi.json`. Não há execução automática de migrations no startup. Migrations preservam reservas e dados legados; as adições do plano 01 devem ser aplicadas no ambiente de destino antes de usar a nova API.

## Ambiente e provedores

### Dados locais para preview da UI

Execute `pnpm seed:preview` na pasta `api`. O script preserva o usuário
`6b1cf96f-b97c-490b-9b93-3a2d8b96d532` (login, senha e avatar) e cria duas
organizações sob sua propriedade: Arena Aurora e Clube Horizonte. Inclui 48
usuários fictícios sem senha, 16 quadras com nomes distintos, membros, horários,
avaliações e reservas entre 40 dias atrás e 20 dias à frente.

As fotos de `../images/sports`, `../images/avatar` e `../images/org-avatars`
são convertidas para WebP em `../web/public/seed-preview`, sem upload externo.
Mantenha o frontend rodando para servir as imagens. As URLs usam `WEB_URL`
(padrão `http://localhost:5173`); `PREVIEW_ASSET_ORIGIN` substitui essa origem.
`PREVIEW_OWNER_ID` permite usar outro usuário existente.

As versões WebP estão versionadas no repositório web. Sem a pasta original
`../images`, o seed reutiliza esses arquivos, com os dois repositórios lado a lado.

IDs estáveis impedem duplicação nas reexecuções. Para **substituir todas as
organizações atualmente pertencentes ao usuário e seus dados associados**,
execute `pnpm seed:preview --reset`. Essa opção salva um backup JSON das organizações,
quadras, imagens, horários, membros, convites, reservas e avaliações em
`node_modules/.cache/preview-backups` antes da substituição transacional.
Não exclui usuários nem muda suas credenciais. Sem `--reset`, registros existentes
são preservados. Não envia e-mails. O seed normal (`pnpm exec prisma db seed`)
continua restrito ao catálogo de esportes.

| Variável | Uso |
| --- | --- |
| `DATABASE_URL` | Conexão PostgreSQL; confirmar banco antes de migrations/seed. |
| `PORT`, `NODE_ENV` | Opcionais; defaults 3000 e development. |
| `JWT_PRIVATE_KEY`, `JWT_PUBLIC_KEY` | Par RSA, PEM completo codificado em base64. Manter chaves fora do Git. |
| `WEB_URL` | Origem da web, por exemplo `http://localhost:5173`; usada em links de convite e recuperação. |
| `GITHUB_OAUTH_CLIENT_ID`, `GITHUB_OAUTH_CLIENT_SECRET`, `GITHUB_OAUTH_CLIENT_REDIRECT_URI` | Credenciais GitHub; callback local `/api/auth/github` na origem da web. |
| `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_CLIENT_REDIRECT_URI` | Credenciais Google; callback local `/api/auth/google` na origem da web. |
| `RESEND_API_KEY` | Envio de recuperação de senha e convites. |
| `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CLOUDINARY_CLOUD_NAME` | Upload de imagens/avatar pela infraestrutura existente. |

O schema atual exige as variáveis de provedores no ambiente; exemplos vazios precisam ser preenchidos antes de utilizar seus fluxos. Usar IDs/callbacks coerentes com a configuração da web e com o cadastro dos provedores. Segredos pertencem somente à API.

Para gerar as chaves JWT localmente, usar um par RSA de 2048 bits (privada PKCS8 e pública SPKI), converter cada PEM completo para base64 e preencher `.env`. Por exemplo, com Node:

```js
const { generateKeyPairSync } = require('node:crypto')
const { writeFileSync } = require('node:fs')
const pair = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
})
writeFileSync('jwt-private.base64', Buffer.from(pair.privateKey).toString('base64'))
writeFileSync('jwt-public.base64', Buffer.from(pair.publicKey).toString('base64'))
```

Os dois arquivos contêm chaves locais: não os versionar e removê-los após configurar o ambiente. O remetente atual de e-mail é fixo, `onboarding@resend.dev`: conferir sua autorização e os destinatários permitidos no ambiente Resend antes de depender da entrega. Convites abrem `/settings`; o usuário entra na conta destinatária e abre Invitations pelo envelope. Não existe rota `/invite` nem aceite automático.

## Funcionalidades e regras entregues

- Cadastro, login por senha/Google/GitHub, perfil de consulta e recuperação de senha. Edição completa de perfil não faz parte do MVP.
- Criação/listagem de organizações, convites/aceite/recusa, membros, remoção e transferência. Apenas owner gerencia membros; não é possível removê-lo ou rebaixá-lo pelo endpoint comum. A UI não cria novos papéis Billing.
- Descoberta por nome/endereço/esporte e proximidade, detalhes, disponibilidade e avaliações.
- Quadras da organização: filtros por nome/status, paginação, contagens globais, edição parcial e publicação/pausa/manutenção. Campos omitidos são preservados; mudanças de funcionamento enviam dias, abertura e fechamento juntos.
- Reservas novas `CONFIRMED`, sem gateway, pagamento, taxas ou reembolso. `PENDING` legados preservam expiração. Preço histórico não muda ao editar a quadra.
- Customer consulta somente suas reservas e cancela antes do início. Owner consulta reservas da organização, cancela antes do término e conclui `CONFIRMED` após o término. Estados finais e conflitos são protegidos pela API.
- Datas em ISO, referência `America/Sao_Paulo`, slots de uma hora, antecedência mínima de uma hora/máxima de 90 dias corridos de calendário e uma reserva ativa por customer/dia. Concorrência protegida transacionalmente.
- Histórico do customer e reservas da organização filtram por status/período agendado; não há filtro por nome da quadra. Membros filtram por nome/e-mail, sem filtro por papel.
- Owner e membros existentes leem dados operacionais conforme o vínculo; escrita de quadras/reservas é exclusiva do owner. Resumo operacional por período/quadra e notificações existentes de consulta/leitura, sem analytics financeiro.

## Verificação otimizada

- Tipos: `pnpm exec tsc --noEmit`; build: `pnpm build`.
- Testes curtos da etapa 04: `pnpm exec vitest run --config vitest.config.unit.ts src/domain/notifications/application/use-cases/list-notifications.spec.ts src/domain/notifications/application/use-cases/read-all-notifications.spec.ts src/domain/identity/application/use-cases/request-password-recover.spec.ts src/domain/identity/application/use-cases/reset-password.spec.ts`.
- Links e templates: `pnpm exec tsx scripts/check-email-links.ts`. Usa a configuração local e captura o envio em memória, sem requests, banco ou e-mail externo.
- Biome apenas nos arquivos alterados; `git diff --check`. Não reformatar o repositório inteiro.

A suíte completa continua disponível em `pnpm test:unit`. Integração: definir `TEST_DATABASE_URL` para banco descartável terminado em `_test` e executar `pnpm test:e2e`; esse comando aplica migrations no destino de testes. Nunca apontar para banco habitual. Não é exigido repetir essa suíte no fechamento quando as evidências anteriores continuarem aplicáveis.

Regenerar contratos somente quando necessário: `pnpm export:openapi` aqui e `pnpm generate:api` em `../web`. A etapa 04 não altera endpoints, DTOs, schema de banco ou cliente gerado.

## Evidências e limites

Etapas anteriores registraram 126 testes unitários, 18 de integração, 30 verificações HTTP e fluxo real em desktop/mobile. Isso é evidência anterior, não uma nova execução nesta etapa. Upload real foi validado no plano 03; entrega externa de e-mail e login OAuth não foram revalidados no fechamento. Settings/Support parciais estão documentados no README da web. Não há implantação ou migração automática no ambiente habitual.
