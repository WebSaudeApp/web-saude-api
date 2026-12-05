import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/database/prisma.service';
import { BuscaService } from '../src/busca/busca.service';

describe('ThrottlerProxy (Rate limit por visitante atrás de proxy - BE-34 #59)', () => {
  let app: INestApplication;

  // Uma app por teste: cada teste começa com os baldes vazios e não depende da ordem.
  beforeEach(async () => {
    const configMap: Record<string, unknown> = {
      THROTTLE_LIMIT: 2,
      THROTTLE_TTL_MS: 60000,
      FRONTEND_PROXY_SECRET: 'segredo-proxy-e2e',
      ELASTICSEARCH_NODE: 'http://localhost:9200',
    };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(ConfigService)
      .useValue({
        get: jest.fn(
          (key: string, defaultValue?: unknown) =>
            configMap[key] ?? defaultValue,
        ),
        getOrThrow: jest.fn((key: string) => {
          if (configMap[key] !== undefined) return configMap[key];
          throw new Error(`Chave ${key} não configurada`);
        }),
      })
      .overrideProvider(PrismaService)
      .useValue({
        $connect: jest.fn().mockResolvedValue(undefined),
        $disconnect: jest.fn().mockResolvedValue(undefined),
        onModuleInit: jest.fn().mockResolvedValue(undefined),
        onModuleDestroy: jest.fn().mockResolvedValue(undefined),
        isDatabaseConnected: jest.fn().mockResolvedValue(true),
        tipoEstabelecimento: {
          findMany: jest
            .fn()
            .mockResolvedValue([{ nome: 'HOSPITAL' }, { nome: 'CLINICA' }]),
        },
      })
      .overrideProvider(BuscaService)
      .useValue({
        estaDisponivel: jest.fn().mockResolvedValue(true),
      })
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    if (app) {
      await app.close();
    }
  });

  it('vaza 429 para visitante A após exceder o limite, mantendo visitante B com 200 (baldes isolados)', async () => {
    const server = app.getHttpServer() as App;

    // Visitante A faz 2 requisições permitidas
    await request(server)
      .get('/estabelecimentos/tipos')
      .set('x-frontend-proxy-secret', 'segredo-proxy-e2e')
      .set('x-frontend-visitor-ip', '203.0.113.10')
      .expect(200);

    await request(server)
      .get('/estabelecimentos/tipos')
      .set('x-frontend-proxy-secret', 'segredo-proxy-e2e')
      .set('x-frontend-visitor-ip', '203.0.113.10')
      .expect(200);

    // 3ª requisição do visitante A excede o limite (429)
    await request(server)
      .get('/estabelecimentos/tipos')
      .set('x-frontend-proxy-secret', 'segredo-proxy-e2e')
      .set('x-frontend-visitor-ip', '203.0.113.10')
      .expect(429);

    // Visitante B, passando pelo mesmo proxy mas com outro IP, recebe 200 (balde isolado)
    await request(server)
      .get('/estabelecimentos/tipos')
      .set('x-frontend-proxy-secret', 'segredo-proxy-e2e')
      .set('x-frontend-visitor-ip', '203.0.113.20')
      .expect(200);
  });

  it('cliente direto que varia x-frontend-visitor-ip sem o segredo não escapa do rate limit', async () => {
    const server = app.getHttpServer() as App;

    // Sem o segredo, cada requisição traz um IP de visitante diferente; a chave continua
    // sendo o IP da conexão (127.0.0.1), então a 3ª passa do limite de 2.
    for (const ip of ['198.51.100.1', '198.51.100.2']) {
      await request(server)
        .get('/estabelecimentos/tipos')
        .set('x-frontend-visitor-ip', ip)
        .expect(200);
    }
    await request(server)
      .get('/estabelecimentos/tipos')
      .set('x-frontend-visitor-ip', '198.51.100.3')
      .expect(429);
  });

  it('cliente direto com o segredo errado também não escapa do rate limit', async () => {
    const server = app.getHttpServer() as App;

    // Com o segredo errado, o IP de visitante também é ignorado: a 3ª passa do limite de 2.
    for (const ip of ['198.51.100.4', '198.51.100.5']) {
      await request(server)
        .get('/estabelecimentos/tipos')
        .set('x-frontend-proxy-secret', 'segredo-errado')
        .set('x-frontend-visitor-ip', ip)
        .expect(200);
    }
    await request(server)
      .get('/estabelecimentos/tipos')
      .set('x-frontend-proxy-secret', 'segredo-errado')
      .set('x-frontend-visitor-ip', '198.51.100.6')
      .expect(429);
  });
});
