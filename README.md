# Web Saúde API

Backend da plataforma **Web Saúde**: busca e consulta de unidades de saúde (hospitais e clínicas).

![Capa da Web Saúde API](docs/images/capa.png)

O frontend (`web-saude-interface`) é um projeto separado. Esta API concentra autenticação, regras de negócio, permissões, validação, acesso ao banco e segurança.

Documentação da API no visual da plataforma: [https://web-saude-api.onrender.com/docs](https://web-saude-api.onrender.com/docs)

```
web-saude/
├── web-saude-api/         ← este repositório
└── web-saude-interface/
```

**Versão atual:** `0.0.1` — **FASE 7 (qualidade)** concluída.  
Fases 1–7 prontas. 2FA e avisos in-app ficam como endurecimento futuro.

---

## Sumário

- [Objetivo](#objetivo)
- [Status da implementação](#status-da-implementação)
- [Stack](#stack)
- [Pré-requisitos](#pré-requisitos)
- [Começando](#começando)
- [Variáveis de ambiente](#variáveis-de-ambiente)
- [Banco de dados](#banco-de-dados)
- [Como rodar](#como-rodar)
- [Endpoints disponíveis](#endpoints-disponíveis)
- [Documentação](#documentação)
- [Arquitetura](#arquitetura)
- [Estrutura de pastas](#estrutura-de-pastas)
- [Segurança já configurada](#segurança-já-configurada)
- [Scripts npm](#scripts-npm)
- [Testes](#testes)
- [Docker](#docker)
- [O que não commitar](#o-que-não-commitar)
- [Regras de desenvolvimento](#regras-de-desenvolvimento)

---

## Objetivo

A plataforma **Web Saúde** permite que pacientes e visitantes encontrem unidades de saúde (hospitais e clínicas) de forma ágil e inteligente, utilizando busca textual com tolerância a acentos e busca por proximidade geográfica (`geo_distance`) alimentada pelo **Elasticsearch** e persistida no **PostgreSQL (Supabase)**.

---

## Status da implementação

| Item | Status |
| --- | --- |
| NestJS + TypeScript | Pronto |
| ConfigModule + validação de `.env` | Pronto |
| Prisma + PostgreSQL (Supabase) | Pronto |
| Docker Compose (PostgreSQL, Elasticsearch, Kibana) | Pronto |
| Elasticsearch 8 (índice, `geo_point`, analisador `asciifolding`) | Pronto |
| Sincronização em tempo real e reindexação | Pronto |
| Busca por proximidade geográfica (`lat`, `lng`, `raioKm`) | Pronto |
| Paginação para scroll infinito (`temMais`, `totalPaginas`) | Pronto |
| Resiliência / Fallback relacional no PostgreSQL | Pronto |
| ValidationPipe global + DTOs em português | Pronto |
| Helmet + CORS | Pronto |
| Rate limiting (`ThrottlerModule`) | Pronto |
| Swagger/OpenAPI + Portal customizado (`/docs`) | Pronto |
| Health check operacional (`GET /health` com banco e Elasticsearch) | Pronto |
| CI/CD no GitHub Actions | Pronto |

---

## Stack

| Tecnologia | Uso |
| --- | --- |
| NestJS 11 | Framework HTTP |
| TypeScript | Linguagem |
| PostgreSQL 16 | Banco de dados |
| Prisma 6 | ORM e migrations |
| Elasticsearch 8 | Busca textual e geográfica (geo_distance) |
| Supabase | PostgreSQL hospedado (padrão atual) |
| Swagger | Documentação da API |
| Helmet | Headers HTTP de segurança |
| class-validator / class-transformer | Validação de entrada |
| Jest + Supertest | Testes unitários e E2E |
| Docker | PostgreSQL local e imagem da API |

Node.js recomendado: **22 LTS**.

---

## Pré-requisitos

- Node.js 22+
- npm 11+
- Docker Desktop (para rodar Elasticsearch, Kibana e PostgreSQL local)
- Conta Supabase (opcional, caso utilize banco PostgreSQL gerenciado em nuvem)
- Git

---

## Começando

### 1. Clonar / abrir o projeto

```bash
cd web-saude-api
```

### 2. Variáveis de ambiente

```bash
cp .env.example .env
```

Preencha `DATABASE_URL` e `DIRECT_URL` no `.env`. As variáveis do Elasticsearch já vêm pré-configuradas para o ambiente local (`http://localhost:9200`).  
O arquivo `.env` **não deve ir para o Git**.

### 3. Instalar dependências

```bash
npm install
```

O Prisma Client é gerado automaticamente no `postinstall`.

### 4. Subir os serviços com Docker (PostgreSQL, Elasticsearch e Kibana)

Para iniciar os serviços de infraestrutura local:

```bash
# Subir o Elasticsearch e o Kibana (painel visual):
docker compose up -d elasticsearch kibana

# Se você não usa Supabase e prefere o PostgreSQL local em container:
docker compose up -d postgres
```

- **Elasticsearch**: [http://localhost:9200](http://localhost:9200) (motor de busca textual e geo_distance)
- **Kibana**: [http://localhost:5601](http://localhost:5601) (painel visual e console Dev Tools)

### 5. Inicializar o índice e sincronizar os dados no Elasticsearch

Com o container do Elasticsearch rodando, prepare o índice e sincronize os dados:

```bash
# 1. Cria o índice 'estabelecimentos_v1' com mapeamento geo_point e analisador asciifolding:
npm run es:init

# 2. Sincroniza todos os estabelecimentos do PostgreSQL para o Elasticsearch:
npm run reindex
```

### 6. Iniciar a API

```bash
npm run start:dev
```

- **API**: [http://localhost:3000](http://localhost:3000)
- **Health check**: [http://localhost:3000/health](http://localhost:3000/health)
- **Swagger / Documentação**: [http://localhost:3000/docs](http://localhost:3000/docs)

---

## Variáveis de ambiente

Todas as variáveis abaixo são **obrigatórias**. A API não sobe se alguma estiver ausente ou inválida.

| Variável | Exemplo | Descrição |
| --- | --- | --- |
| `NODE_ENV` | `development` | `development`, `production` ou `test` |
| `PORT` | `3000` | Porta HTTP |
| `CORS_ORIGINS` | `http://localhost:5173,http://localhost:3000` | Origens permitidas, separadas por vírgula. **Nunca** use `*` em produção |
| `DATABASE_URL` | connection string do pooler (porta `6543`) | Prisma em runtime (modo transação / PgBouncer) |
| `DIRECT_URL` | connection string de sessão (porta `5432`) | Prisma Migrate e DDL |
| `THROTTLE_TTL_MS` | `60000` | Janela do rate limit, em milissegundos |
| `THROTTLE_LIMIT` | `100` | Máximo de requisições por visitante na janela |
| `FRONTEND_PROXY_SECRET` | 32+ caracteres aleatórios | Segredo compartilhado com o proxy do front (BE-34). Obrigatório em produção |
| `SWAGGER_ENABLED` | `true` | Painel em `/docs`. `true` em desenvolvimento e na Render atual |
| `ELASTICSEARCH_NODE` | `http://localhost:9200` | URL do cluster Elasticsearch (opcional, padrão `http://localhost:9200`) |
| `ELASTICSEARCH_USERNAME` | `elastic` | Usuário para autenticação básica no Elasticsearch (opcional) |
| `ELASTICSEARCH_PASSWORD` | `sua-senha` | Senha para autenticação básica no Elasticsearch (opcional) |
| `ELASTICSEARCH_API_KEY` | `chave-api-base64` | Chave de API para Elastic Cloud (opcional) |

### Senha na connection string

Caracteres especiais da senha precisam estar **URL-encoded**:

| Caractere | Encode |
| --- | --- |
| `#` | `%23` |
| `@` | `%40` |
| `%` | `%25` |
| ` ` (espaço) | `%20` |

Exemplo de URLs (placeholders):

```env
DATABASE_URL="postgresql://postgres.PROJECT_REF:[YOUR-PASSWORD]@aws-0-us-west-2.pooler.supabase.com:6543/postgres?pgbouncer=true"
DIRECT_URL="postgresql://postgres.PROJECT_REF:[YOUR-PASSWORD]@aws-0-us-west-2.pooler.supabase.com:5432/postgres"
```

PostgreSQL local (Docker):

```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/websaude"
DIRECT_URL="postgresql://postgres:postgres@localhost:5432/websaude"
```

---

## Banco de dados

### Prisma

Arquivo: `prisma/schema.prisma`

- `DATABASE_URL` — queries da aplicação (pooler)
- `DIRECT_URL` — migrations

Modelos atuais: `TipoEstabelecimento`, `Estabelecimento`, `Especialidade`, `EstabelecimentoEspecialidade`, `HorarioFuncionamento`, `Midia`, `Endereco`, `Contato`.

Comandos:

```bash
npx prisma generate          # gera o client
npx prisma migrate dev       # cria migration (a partir da FASE 2)
npx prisma migrate deploy    # aplica migrations em produção
npx prisma studio            # UI local das tabelas
```

Nunca altere o banco na mão de forma descontrolada. Sempre via migration versionada.

### Health check do banco

O `PrismaService` executa `SELECT 1` no `GET /health`.

---

## Como rodar

| Modo | Comando | Quando usar |
| --- | --- | --- |
| Desenvolvimento (watch) | `npm run start:dev` | Dia a dia |
| Debug | `npm run start:debug` | Breakpoints |
| Produção (já compilado) | `npm run build` e `npm run start:prod` | Deploy |

A API escuta em `http://localhost:${PORT}`.

---

## Endpoints disponíveis

### Saúde e Disponibilidade da API

| Método | Rota | Auth | Descrição |
| --- | --- | --- | --- |
| `GET` | `/` | pública | Retorna status simplificado (`{ "mensagem": "api online" }`) |
| `GET` | `/health` | pública (fora do rate limit) | Só o PostgreSQL decide o status HTTP: banco fora → `503` (`status: "erro"`); banco ok e Elasticsearch fora → `200` com `status: "degradado"` e `elasticsearch: "desconectado"` (a busca com localização usa o fallback no PostgreSQL); ES no ar mas sem o alias de busca (em geral, o ES subiu depois da API: no boot a própria API cria índice e alias quando o ES já está no ar) → `200` `degradado` com `indiceBusca: "ausente"`; `indiceBusca: "disponivel"` quer dizer que o alias existe, não que o índice foi carregado; checagem do índice inconclusiva (timeout ou chave sem permissão de metadados, 403) → `indiceBusca: "desconhecido"` sem degradar o status; as checagens do ES têm prazo de 1,5 s sem retentativas; tudo ok → `200` com `status: "ok"` |
| `GET` | `/disponibilidade` | pública | Alias para `/health` |

Exemplo de resposta **200 OK**:
```json
{
  "status": "ok",
  "banco": "conectado",
  "elasticsearch": "conectado",
  "indiceBusca": "disponivel"
}
```

---

### Estabelecimentos e Busca Geográfica

| Método | Rota | Auth | Descrição |
| --- | --- | --- | --- |
| `GET` | `/estabelecimentos` | pública | Busca com filtros avançados e proximidade geográfica (`geo_distance`) |
| `GET` | `/estabelecimentos/tipos` | pública | Lista os tipos suportados (`HOSPITAL`, `CLINICA`) |
| `GET` | `/estabelecimentos/:id` | pública | Detalhes completos da unidade (endereço, horários, especialidades, fotos) |
| `POST` | `/estabelecimentos` | pública | Cadastra novo estabelecimento de saúde |
| `PATCH` | `/estabelecimentos/:id` | pública | Edição parcial dos dados da unidade |
| `DELETE` | `/estabelecimentos/:id` | pública | Exclusão lógica da unidade |
| `PUT` | `/estabelecimentos/:id/especialidades` | pública | Vincula especialidades atendidas |
| `PUT` | `/estabelecimentos/:id/horarios` | pública | Define quadro de horários de funcionamento |
| `POST` | `/estabelecimentos/:id/midias` | pública | Upload de fotos (JPG/PNG/WEBP até 5MB) |
| `DELETE` | `/estabelecimentos/:id/midias/:midiaId` | pública | Remove foto associada |
| `GET` | `/midias/:id` | pública | Detalhes de mídia específica |

#### Parâmetros de Busca Geográfica (`GET /estabelecimentos`):
- `termo`: texto livre em nome, cidade, bairro e especialidade (ignora acentos via `asciifolding` no ES e `unaccent` no PostgreSQL; não pesquisa logradouro e sem fuzziness).
- `tipo`: tipo da unidade (`HOSPITAL` ou `CLINICA`).
- `especialidade`: ID ou nome exato da especialidade (insensível a acento/caixa).
- `cidade`: nome completo exato da cidade (insensível a acento/caixa).
- `estado`: sigla da UF (2 letras).
- `lat` e `lng`: coordenadas de geolocalização do usuário (ex: `-5.09194`, `-42.80336`).
- `raioKm`: raio de alcance em quilômetros (padrão `10`, máximo `50`).
- `pagina` e `limite`: controle de paginação (padrão `1` e `20`).

**Formato da resposta:**
```json
{
  "dados": [
    {
      "id": "uuid-da-unidade",
      "nome": "Hospital Regional Justino Luz",
      "tipo": { "id": "uuid", "nome": "HOSPITAL" },
      "endereco": {
        "cidade": "Picos",
        "estado": "PI",
        "latitude": -7.07897,
        "longitude": -41.46825
      },
      "distanciaKm": 1.2,
      "notaMedia": 4.5,
      "totalReviews": 12
    }
  ],
  "paginacao": {
    "pagina": 1,
    "limite": 20,
    "total": 45,
    "totalPaginas": 3,
    "temMais": true
  }
}
```

> **Scroll Infinito**: O campo `temMais` (`pagina < totalPaginas`) informa diretamente ao front-end se há novas páginas para carregar.  
> **Resiliência / Fallback**: Se o cluster Elasticsearch estiver indisponível (conexão, timeout, 5xx/429 ou índice inexistente), a busca **com localização** faz fallback transparente para o PostgreSQL. Erros 400 do ES (bug de query) e erros internos não caem no fallback.

---

## Documentação

O `/docs` **não usa Swagger UI**. É um portal no visual do Web Saúde: header, cards, papéis e login com e-mail/senha.

- Local: [http://localhost:3000/docs](http://localhost:3000/docs)
- Produção: [https://web-saude-api.onrender.com/docs](https://web-saude-api.onrender.com/docs)

Arquivos: `docs-assets/index.html`, `app.css`, `app.js`. A spec OpenAPI continua em `/docs-json` para ferramentas.

Entre com a mesma conta da plataforma. Depois abra uma rota e clique em **Enviar**.

![Portal de documentação Web Saúde](docs/images/portal.png)

---

## Arquitetura

![Arquitetura da API](docs/images/arquitetura.svg)

Fluxo interno de cada request:

```
Controller → DTO / Validation → Guard / Authorization → Service → Prisma → PostgreSQL
```

Regras de negócio ficam nos **services**, não nos controllers.

Módulos atuais:

| Módulo | Descrição / Responsabilidade |
| --- | --- |
| `busca` | Integração com Elasticsearch (indexação, busca full-text e geo_distance) |
| `common` | Configuração, filtros globais, interceptors, DTOs e validações |
| `database` | `PrismaService` global conectado ao PostgreSQL |
| `disponibilidade` | Health check (`GET /health`, `GET /`, status do banco e elasticsearch) |
| `docs` | Portal customizado de documentação da API (`/docs`) e OpenAPI (`/docs-json`) |
| `estabelecimentos` | Gestão completa de unidades de saúde, busca com geolocalização, horários e mídias |

---

## Estrutura de pastas

```
web-saude-api/
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── docs/
│   └── images/
├── docs-assets/
├── src/
│   ├── busca/
│   ├── common/
│   ├── database/
│   ├── disponibilidade/
│   ├── docs/
│   ├── estabelecimentos/
│   ├── app.module.ts
│   └── main.ts
├── test/
├── .env.example
├── .gitignore
├── docker-compose.yml
├── Dockerfile
├── package.json
└── README.md
```

---

## Segurança já configurada

- **Helmet** — headers HTTP
- **CORS** — lista explícita em `CORS_ORIGINS`; `*` bloqueado em produção
- **Rate limit** — 100 requisições / 60s por visitante (ajustável; detalhes abaixo). Endpoints de auth terão limite mais restrito na FASE 2

- **ValidationPipe** — `whitelist`, `forbidNonWhitelisted`, `transform`
- **Secrets** — somente no `.env`, nunca no código

### Rate limit por visitante (BE-34 #59)

- **Topologia.** Visitante → front (servidor Next, rotas `/api/*`) → API. Quem chama a API direto, sem passar pelo front, não tem o segredo e cai no IP da conexão (abaixo).
- **Chave do limite.** O `AppThrottlerGuard` escolhe de quem é cada requisição:
  - com o cabeçalho `X-Frontend-Proxy-Secret` igual a `FRONTEND_PROXY_SECRET` (comparação em tempo constante), a chave é o IP que vem em `X-Frontend-Visitor-IP`, que precisa ser **exatamente um IP** (lista é recusada);
  - sem o segredo, com segredo errado ou sem IP válido, a chave é o **IP da conexão**, que o cliente não consegue forjar. Nenhum cabeçalho do cliente (`X-Forwarded-For` incluído) é lido nesse caminho.
  - Atrás de um proxy reverso (Nginx, balanceador, rede do Docker), o IP da conexão é o do proxy: todos os clientes diretos que chegam por ele dividem um balde. Nesse caminho, um `429` não aponta o abusador; aponta o balde coletivo.
- **O que o front vai fazer** ([FRONT-21](https://github.com/WebSaudeApp/web-saude-interface/issues/47)). Hoje o proxy do front repassa só `Content-Type` e `Authorization`. Quando a FRONT-21 entrar, o proxy do front vai ler o IP do visitante do cabeçalho que a hospedagem dele define, em um lugar só, e **sobrescrever** `X-Frontend-Visitor-IP` com esse valor (nunca acrescentar nem copiar o do cliente), enviando junto o `X-Frontend-Proxy-Secret`.
- **Até lá**, todas as requisições que chegam pelo mesmo proxy dividem o balde do IP dele. É o comportamento de antes deste guard.
- **`FRONTEND_PROXY_SECRET`** é obrigatório em `NODE_ENV=production`, com no mínimo 32 caracteres: sem ele a API não sobe. Fora de produção é opcional (se definido, também precisa de 32 caracteres ou mais); sem ele, o cabeçalho do visitante é ignorado.
- **Por que 100 por minuto.** O limite é antiabuso, não cota de uso: operadoras móveis colocam muitos usuários atrás do mesmo IP, e um limite baixo bloquearia gente de verdade. O número vai ser reavaliado com a busca por área ([FRONT-12](https://github.com/WebSaudeApp/web-saude-interface/issues/38)).
- Limite na borda do front, IPv6 por bloco e rotação do segredo ficam para a BE-47 (#79).

### Logs sem dados de localização e busca (BE-31)

- O que **nunca** deve ir para logs: coordenadas (`lat`, `lng`), termos de busca, especialidades, senha, JWT, refresh token, código de e-mail, token de recuperação, connection string.
- **Formato:** cada request gera uma linha `MÉTODO /rota [nomes_dos_parâmetros] status duração` (ex.: `GET /estabelecimentos [especialidade,lat,lng,termo] 200 12ms`). Entram só o molde da rota (ex.: `/estabelecimentos/:id`, sem o valor do `:id`) e os **nomes** dos parâmetros da query, em ordem alfabética; os **valores** nunca entram.
- Só entram nomes que são identificadores (letra ou `_`, depois letras, dígitos ou `_`, até 40 caracteres). Os que não são (por exemplo, uma coordenada enviada sem `=`, como `?-8.05&-34.88`) viram um marcador com a contagem: `[?x2]`. Acima de 20 nomes válidos, o restante não entra no log.
- Corpos e headers não são logados. Erros 5xx vão para o logger com a mesma linha (sem valores) e sem stack na resposta HTTP. Quando a busca no Elasticsearch falha, o log leva só a classe do erro, o status HTTP e o tipo do erro devolvido pelo ES (ex.: `ResponseError HTTP 404 index_not_found_exception`, ou só `ConnectionError` com o ES fora do ar), não a mensagem (que repete trechos da consulta).

#### Retenção dos logs

- **Teste (Render, plano gratuito):** **7 dias** no plano Hobby (gratuito), sem opção de configurar o prazo (fonte: [Render — Logs, "Retention period"](https://render.com/docs/logging), consultada em 25/11/2026). Confere com o painel: em 24/11/2026 os logs dos deploys de 01 e 02/11 já tinham expirado.
- **Produção:** prazo de retenção a definir no checklist de deploy da BE-33 (#55).

---

## Scripts npm

| Script | Descrição |
| --- | --- |
| `npm run start:dev` | Sobe a API em watch |
| `npm run start:debug` | Sobe com debugger |
| `npm run start:prod` | Sobe a build (`dist/`) |
| `npm run build` | Compila TypeScript |
| `npm run lint` | ESLint (com `--fix`) |
| `npm run lint:ci` | ESLint sem alterar arquivos (usado no GitHub Actions) |
| `npm run format` | Prettier |
| `npm test` | Testes unitários |
| `npm run test:watch` | Unitários em watch |
| `npm run test:cov` | Coverage |
| `npm run test:e2e` | Testes E2E (incluindo testes com Elasticsearch) |
| `npm run prisma:generate` | Gera o Prisma Client |
| `npm run es:init` | Cria o índice `estabelecimentos_v1` com analisador `asciifolding`, mapeamento `geo_point` e alias |
| `npm run reindex` | Reindexa todos os estabelecimentos do PostgreSQL para o Elasticsearch |

---

## Testes

```bash
# Testes unitários
npm test

# Testes E2E: sobe o PostgreSQL e o Elasticsearch locais e prepara o banco
docker compose up -d
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/websaude DIRECT_URL=postgresql://postgres:postgres@localhost:5432/websaude npx prisma migrate deploy
npm run test:e2e
```

O `migrate deploy` precisa das URLs locais na frente: o Prisma lê o `.env`, e o `.env` do dia a dia aponta para o banco remoto. No PowerShell, defina antes `$env:DATABASE_URL` e `$env:DIRECT_URL` com o mesmo valor.

`npm run test:e2e` exige o `docker compose up -d` de pé (PostgreSQL e Elasticsearch) e **falha** sem ele: não há skip silencioso.

Na FASE 7 já há:

- unitários extras (tokens, redação de logs, fluxo do gestor)
- E2E de auth, unidades, paciente, gestor e admin
- GitHub Actions (lint, migrate, unit, e2e, build) em todo push/PR para `main`
- log HTTP (método, rota, status, duração) sem senha/JWT
- dump operacional em `backups/` (`npm run backup`)

2FA e notificações in-app ficam como endurecimento futuro.

### Isolamento dos testes (QA-07)

Os testes nunca escrevem no banco nem no índice de quem os roda.

**De onde vêm as URLs.** O `test/ambiente-de-teste.ts` monta o ambiente nesta ordem: shell (inclui o `env` do CI), `.env.test`, `.env`, padrão local (`localhost:5432` e `localhost:9200`). O `.env.test` é opcional e fica fora do git.

**A guarda** (`src/common/config/guard-test-env.ts`, chamada pelo `test/setup-env.ts` antes de cada arquivo de teste e pelo `globalSetup` antes da execução):

- confere `DATABASE_URL`, `DIRECT_URL` e `ELASTICSEARCH_NODE`;
- só aceita `localhost`, `127.0.0.1`, `::1`, `postgres` e `elasticsearch`, no hostname **e** no `host=` da query;
- bloqueia valor que não é uma URL legível (falha fechada);
- para rodar contra um host remoto de propósito, defina `ALLOW_REMOTE_TEST_DATABASE=true`.

**Descarte ou aborto.** Uma URL remota que vem do `.env` comum é **descartada**: os testes caem no padrão local, para não travar quem acabou de clonar o projeto. Uma URL remota no shell ou no `.env.test` foi escolhida de propósito e **aborta** a execução.

**Uma linha por execução** diz o banco e o Elasticsearch em uso, de onde vieram e o que foi ignorado:

```
[QA-07] Testes usando o banco localhost:5432/websaude (origem: padrão) e o Elasticsearch localhost:9200 (origem: .env). Ignorado do .env por ser remoto: DATABASE_URL (aws-0-us-west-2.pooler.supabase.com:6543/postgres).
```

**Índice por execução.** Cada `npm run test:e2e` usa um índice e um alias só dele (`estabelecimentos_e2e_<execução>`), definidos no `test/global-setup-e2e.ts`. A aplicação cria o índice no boot, e o `test/global-teardown-e2e.ts` apaga no fim, mesmo quando um teste falha no meio; se não conseguir apagar, a execução falha. As variáveis `ELASTICSEARCH_ALIAS_ESTABELECIMENTOS` e `ELASTICSEARCH_INDEX_ESTABELECIMENTOS` só valem com `NODE_ENV=test`: em produção são ignoradas.

**Ids por execução.** Os e2e geram ids e nomes com um sufixo da execução, então duas execuções não colidem.

---

## CI/CD

Workflow: `.github/workflows/ci.yml`.

Em cada push e pull request para `main`:

1. Sobe PostgreSQL 16
2. `npm ci`
3. `npm run lint:ci`
4. `npx prisma migrate deploy`
5. `npm test` e `npm run test:e2e`
6. `npm run build`

Deploy na Render continua por `autoDeploy` no `render.yaml`. A imagem Docker aplica `prisma migrate deploy` na subida.

---

## Docker

### Subir todos os serviços locais (PostgreSQL, Elasticsearch e Kibana)

Você pode subir toda a infraestrutura local com um único comando:

```bash
# Sobe todos os containers em background:
docker compose up -d

# Verificar se todos os containers estão saudáveis (healthy/up):
docker compose ps

# Acompanhar logs de todos os serviços:
docker compose logs -f

# Parar todos os serviços:
docker compose down
```

Serviços disponíveis:
- **API NestJS**: [http://localhost:3000](http://localhost:3000)
- **Elasticsearch 8**: [http://localhost:9200](http://localhost:9200)
- **Kibana (UI visual)**: [http://localhost:5601](http://localhost:5601)
- **PostgreSQL 16**: `localhost:5432`

---

### PostgreSQL local

```bash
docker compose up -d postgres
docker compose ps
docker compose logs -f postgres
docker compose down
```

Credenciais locais padrão: usuário `postgres`, senha `postgres`, banco `websaude`, porta `5432`.

Redis está **comentado** no `docker-compose.yml`, reservado para cache/filas (BullMQ) em fase futura. Não subir Redis só por subir.

### Elasticsearch local e Kibana

O Elasticsearch é utilizado para a busca textual tolerante a variações e acentos (`asciifolding`) e busca geográfica por proximidade (`geo_distance` / `geo_point`).

```bash
# Subir o Elasticsearch local com Docker (porta 9200)
docker compose up -d elasticsearch

# Verificar status do serviço
docker compose ps elasticsearch

# Testar se o nó está respondendo
curl -s http://localhost:9200/_cat/health?v

# Ver logs do Elasticsearch
docker compose logs -f elasticsearch

# Parar o serviço
docker compose stop elasticsearch

# Subir a interface visual do Kibana (opcional, porta 5601)
docker compose up -d kibana
```

**Kibana (Painel Visual):**
- Acesse via navegador em: [http://localhost:5601](http://localhost:5601)
- Permite gerenciar índices, checar mapeamentos e utilizar a ferramenta **Dev Tools** para testes manuais de consultas DSL (`geo_distance`, `match`, etc.).

**Configurações do container local:**
- Imagem: `docker.elastic.co/elasticsearch/elasticsearch:8.15.2` (nó único: `discovery.type=single-node`)
- Limites de memória: `512MB` de heap JVM (`ES_JAVA_OPTS=-Xms512m -Xmx512m`)
- Segurança local: `xpack.security.enabled=false` (acesso direto em `http://localhost:9200` para agilizar desenvolvimento)
- Persistência: volume nomeado `elasticsearch_data` em `/usr/share/elasticsearch/data`
- Healthcheck: validação contínua da saúde do cluster a cada 10s

#### Decisão de Produção para o Elasticsearch

Como o **Render** (onde a API está hospedada) não fornece serviço gerenciado de Elasticsearch, foram avaliadas as seguintes opções para o ambiente de produção:

1. **Elastic Cloud (SaaS gerenciado da Elastic):**
   - *Custo estimado:* ~\$16 a \$30 / mês (cluster de entrada com 1GB a 2GB RAM).
   - *Vantagens:* Gerenciado diretamente pela Elastic, com backups, patches de segurança e alta confiabilidade automáticos.
   - *Conexão:* HTTPS com `ELASTICSEARCH_NODE` e `ELASTICSEARCH_API_KEY` (ou Basic Auth).
2. **Servidor VPS Próprio (Hetzner / DigitalOcean / AWS Lightsail):**
   - *Custo estimado:* ~\$6 a \$12 / mês (instância 4GB RAM rodando Elasticsearch em Docker atrás de proxy SSL).
   - *Vantagens:* Custo fixo previsível e maior capacidade de memória para a mesma faixa de preço.

**Decisão Adotada:**
A API NestJS é totalmente agnóstica de provedor: a conexão é configurada via `ELASTICSEARCH_NODE`, `ELASTICSEARCH_USERNAME` e `ELASTICSEARCH_PASSWORD` (ou `ELASTICSEARCH_API_KEY`). Para produção inicial, adota-se **Elastic Cloud (plano inicial)** ou **VPS dedicada com Docker**, garantindo isolamento da memória do Elasticsearch em relação ao container da API.

### Imagem da API

```bash
docker build -t web-saude-api .
docker run --env-file .env -p 3000:3000 web-saude-api
```

O `Dockerfile` usa Node 22 Alpine, instala dependências, gera o Prisma Client e compila a API.

---

## O que não commitar

Já coberto pelo `.gitignore`:

- `node_modules/`
- `dist/`, `build/`, `coverage/`
- `.env` e variantes locais
- logs, cache, temporários
- `uploads/` (imagens enviadas)

Pode ir para o Git: código-fonte, `package.json`, `package-lock.json`, `.env.example`, Prisma schema/migrations, Dockerfiles.

---

## Regras de desenvolvimento

- Não trocar NestJS, PostgreSQL ou Prisma sem autorização.
- Não instalar dependência sem necessidade clara.
- Não colocar secret no código nem credencial no Git.
- Não desabilitar segurança para “fazer funcionar”.
- Não usar `any` sem necessidade.
- Não ignorar erro de TypeScript.
- Controllers magros; regras de negócio e busca nos services.
- Lint, testes unitários e build depois de mudanças importantes.

---

## Licença

`UNLICENSED` — uso interno do projeto Web Saúde.
