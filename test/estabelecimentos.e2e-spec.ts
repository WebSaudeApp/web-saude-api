import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { errors } from '@elastic/elasticsearch';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/database/prisma.service';
import { BuscaService } from '../src/busca/busca.service';
import { ALIAS_ESTABELECIMENTOS } from '../src/busca/constantes';

jest.setTimeout(180000);

type Estabelecimento = {
  id: string;
  nome: string;
  tipo: { nome: string };
  endereco: { id: string; logradouro: string; bairro: string | null };
  contatos: Array<{ tipo: string; valor: string }>;
  especialidades: Array<{ id: string; nome: string }>;
  horarios: Array<{
    diaSemana: string;
    horaAbertura: string;
    horaFechamento: string;
    atende24h: boolean;
  }>;
  notaMedia: number;
  totalReviews: number;
};

describe('Estabelecimentos (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const suffix = Date.now();
  const especialidadeNome = `Cardiologia ${suffix}`;
  const unitIds: string[] = [];
  let especialidadeId: string | undefined;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    prisma = app.get(PrismaService);
    await app.init();

    // Os tipos HOSPITAL e CLINICA vêm do seed da migration init: sem upsert aqui, o teste de
    // /estabelecimentos/tipos fica vermelho se o seed sumir (QA-06 #57).

    // e2e exige `docker compose up`: sem o ES, falha aqui em vez de seguir em silêncio.
    const buscaService = app.get(BuscaService);
    if (!(await buscaService.estaDisponivel())) {
      throw new Error(
        'Elasticsearch indisponível: os e2e exigem `docker compose up -d`.',
      );
    }
    await buscaService.inicializarIndice();
  });

  afterAll(async () => {
    if (prisma) {
      const units = await prisma.estabelecimento.findMany({
        where: { id: { in: unitIds } },
        select: { enderecoId: true },
      });
      await prisma.estabelecimento.deleteMany({
        where: { id: { in: unitIds } },
      });
      await prisma.endereco.deleteMany({
        where: { id: { in: units.map((unit) => unit.enderecoId) } },
      });
      if (especialidadeId) {
        await prisma.especialidade.deleteMany({
          where: { id: especialidadeId },
        });
      }
    }
    if (app) {
      if (unitIds.length > 0) {
        try {
          const buscaService = app.get(BuscaService);
          if (await buscaService.estaDisponivel()) {
            for (const id of unitIds) {
              await buscaService.removerEstabelecimento(id).catch(() => {});
            }
          }
        } catch {
          // ignora se buscaService não estiver acessível
        }
      }
      await app.close();
    }
  });

  it('cadastra, detalha, edita, busca e remove um estabelecimento', async () => {
    const tipos = await request(app.getHttpServer())
      .get('/estabelecimentos/tipos')
      .expect(200);
    expect((tipos.body as Array<{ nome: string }>).map((t) => t.nome)).toEqual(
      expect.arrayContaining(['HOSPITAL', 'CLINICA']),
    );

    const especialidade = await prisma.especialidade.create({
      data: { nome: especialidadeNome },
    });
    especialidadeId = especialidade.id;

    await request(app.getHttpServer())
      .post('/estabelecimentos')
      .send({
        nome: 'Tipo inexistente',
        tipo: 'LABORATORIO',
        endereco: {
          cep: '50000000',
          logradouro: 'Rua A',
          numero: '1',
          cidade: 'Recife',
          estado: 'PE',
          latitude: -8.0476,
          longitude: -34.877,
        },
      })
      .expect(400);

    await request(app.getHttpServer())
      .post('/estabelecimentos')
      .send({
        nome: 'Contato inválido',
        tipo: 'HOSPITAL',
        endereco: {
          cep: '50000000',
          logradouro: 'Rua A',
          numero: '1',
          cidade: 'Recife',
          estado: 'PE',
          latitude: -8.0476,
          longitude: -34.877,
        },
        contatos: [{ tipo: 'EMAIL', valor: 'sem-arroba' }],
      })
      .expect(400);

    const created = await request(app.getHttpServer())
      .post('/estabelecimentos')
      .send({
        nome: `Hospital Teste ${suffix}`,
        tipo: 'hospital',
        endereco: {
          cep: '50000-000',
          logradouro: 'Rua das Flores',
          numero: '100',
          bairro: 'Boa Viagem',
          cidade: 'Recife',
          estado: 'pe',
          latitude: -8.0476,
          longitude: -34.877,
        },
        contatos: [
          { tipo: 'TELEFONE', valor: '8133334444' },
          { tipo: 'EMAIL', valor: 'Contato@Hospital.com' },
        ],
      })
      .expect(201);
    const unit = created.body as Estabelecimento;
    unitIds.push(unit.id);
    expect(unit.tipo.nome).toBe('HOSPITAL');
    expect(unit.endereco).toMatchObject({
      logradouro: 'Rua das Flores',
      bairro: 'Boa Viagem',
    });
    expect(unit.contatos).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ tipo: 'TELEFONE', valor: '8133334444' }),
        expect.objectContaining({
          tipo: 'EMAIL',
          valor: 'contato@hospital.com',
        }),
      ]),
    );
    expect(unit.notaMedia).toBe(0);

    const withSpecialties = await request(app.getHttpServer())
      .put(`/estabelecimentos/${unit.id}/especialidades`)
      .send({ especialidadeIds: [especialidadeId] })
      .expect(200);
    expect(
      (withSpecialties.body as Estabelecimento).especialidades.map((e) => e.id),
    ).toEqual([especialidadeId]);

    await request(app.getHttpServer())
      .put(`/estabelecimentos/${unit.id}/horarios`)
      .send({
        horarios: [
          {
            diaSemana: 'SEGUNDA',
            horaAbertura: '18:00',
            horaFechamento: '08:00',
          },
        ],
      })
      .expect(400);

    const withHours = await request(app.getHttpServer())
      .put(`/estabelecimentos/${unit.id}/horarios`)
      .send({
        horarios: [
          {
            diaSemana: 'SEGUNDA',
            horaAbertura: '08:00',
            horaFechamento: '18:00',
          },
          { diaSemana: 'DOMINGO', atende24h: true },
        ],
      })
      .expect(200);
    expect((withHours.body as Estabelecimento).horarios).toEqual([
      expect.objectContaining({
        diaSemana: 'DOMINGO',
        horaAbertura: '00:00',
        horaFechamento: '23:59',
        atende24h: true,
      }),
      expect.objectContaining({
        diaSemana: 'SEGUNDA',
        horaAbertura: '08:00',
        horaFechamento: '18:00',
        atende24h: false,
      }),
    ]);

    const edited = await request(app.getHttpServer())
      .patch(`/estabelecimentos/${unit.id}`)
      .send({
        endereco: { bairro: `Pina ${suffix}` },
        contatos: [{ tipo: 'WHATSAPP', valor: '81999998888' }],
      })
      .expect(200);
    expect((edited.body as Estabelecimento).endereco).toMatchObject({
      logradouro: 'Rua das Flores',
      bairro: `Pina ${suffix}`,
    });
    expect((edited.body as Estabelecimento).contatos).toEqual([
      expect.objectContaining({ tipo: 'WHATSAPP', valor: '81999998888' }),
    ]);

    const detail = await request(app.getHttpServer())
      .get(`/estabelecimentos/${unit.id}`)
      .expect(200);
    expect(detail.body).toMatchObject({ notaMedia: 0, totalReviews: 0 });

    // Registros chamariz: casam com o termo e falham em UM filtro cada. Sem eles, ignorar o
    // tipo, a cidade ou a especialidade ainda dava total 1 (QA-06 #57).
    const chamarizIds: string[] = [];
    const criarChamariz = async (
      tipo: string,
      cidade: string,
      comEspecialidade: boolean,
    ) => {
      const resposta = await request(app.getHttpServer())
        .post('/estabelecimentos')
        .send({
          nome: `Chamariz ${tipo} ${cidade} ${suffix}`,
          tipo,
          endereco: {
            cep: '50000-000',
            logradouro: 'Rua das Flores',
            numero: '200',
            bairro: `Pina ${suffix}`,
            cidade,
            estado: 'PE',
            latitude: -8.0476,
            longitude: -34.877,
          },
        })
        .expect(201);
      const id = (resposta.body as Estabelecimento).id;
      unitIds.push(id);
      chamarizIds.push(id);
      if (comEspecialidade) {
        await request(app.getHttpServer())
          .put(`/estabelecimentos/${id}/especialidades`)
          .send({ especialidadeIds: [especialidadeId] })
          .expect(200);
      }
    };
    await criarChamariz('CLINICA', 'Recife', true); // falha só no tipo
    await criarChamariz('HOSPITAL', 'Olinda', true); // falha só na cidade
    await criarChamariz('HOSPITAL', 'Recife', false); // falha só na especialidade

    const search = await request(app.getHttpServer())
      .get('/estabelecimentos')
      .query({
        termo: `Pina ${suffix}`,
        tipo: 'HOSPITAL',
        cidade: 'recife',
        especialidade: especialidadeNome,
      })
      .expect(200);
    const searchBody = search.body as {
      dados: Estabelecimento[];
      paginacao: { total: number };
    };
    expect(searchBody.paginacao.total).toBe(1);
    expect(searchBody.dados[0].id).toBe(unit.id);

    // Remove os chamarizes pela API para tirá-los também do índice do ES.
    for (const id of chamarizIds) {
      await request(app.getHttpServer())
        .delete(`/estabelecimentos/${id}`)
        .expect(200);
    }

    // BE-28: Fallback relacional no PostgreSQL quando o Elasticsearch estiver indisponível
    const buscaService = app.get(BuscaService);
    const spyBuscarES = jest
      .spyOn(buscaService, 'buscarEstabelecimentos')
      .mockRejectedValueOnce(
        new errors.ConnectionError(
          'Conexão recusada no cluster Elasticsearch',
          {
            meta: {},
          } as never,
        ),
      );

    const fallbackResponse = await request(app.getHttpServer())
      .get('/estabelecimentos')
      .query({
        lat: -8.0476,
        lng: -34.877,
        raioKm: 10,
      })
      .expect(200);

    const fallbackBody = fallbackResponse.body as {
      dados: Array<Estabelecimento & { distanciaKm?: number }>;
      paginacao: { total: number };
    };

    expect(fallbackBody.paginacao.total).toBeGreaterThanOrEqual(1);
    const itemEncontrado = fallbackBody.dados.find((d) => d.id === unit.id);
    expect(itemEncontrado).toBeDefined();
    expect(itemEncontrado?.distanciaKm).toBeDefined();
    expect(typeof itemEncontrado?.distanciaKm).toBe('number');
    expect(spyBuscarES).toHaveBeenCalled();

    await request(app.getHttpServer())
      .delete(`/estabelecimentos/${unit.id}`)
      .expect(200);
    await request(app.getHttpServer())
      .get(`/estabelecimentos/${unit.id}`)
      .expect(404);
    expect(
      await prisma.endereco.count({ where: { id: unit.endereco.id } }),
    ).toBe(0);
  }, 180000);

  it('propaga cadastro, edição e remoção do Postgres para o índice do Elasticsearch (BE-15)', async () => {
    const buscaService = app.get(BuscaService);
    // Sem ES este teste deve FALHAR (não pode passar em silêncio): e2e exige docker compose up.
    expect(await buscaService.estaDisponivel()).toBe(true);
    const refresh = () =>
      buscaService
        .obterCliente()
        .indices.refresh({ index: ALIAS_ESTABELECIMENTOS });

    const created = await request(app.getHttpServer())
      .post('/estabelecimentos')
      .send({
        nome: `Sync CRUD ${suffix}`,
        tipo: 'HOSPITAL',
        endereco: {
          cep: '50000-000',
          logradouro: 'Rua Sync',
          numero: '1',
          cidade: 'Recife',
          estado: 'PE',
          latitude: -8.05,
          longitude: -34.88,
        },
      })
      .expect(201);
    const id = (created.body as Estabelecimento).id;
    unitIds.push(id);

    await refresh();
    expect((await buscaService.obterEstabelecimentoPorId(id))?.nome).toBe(
      `Sync CRUD ${suffix}`,
    );

    await request(app.getHttpServer())
      .patch(`/estabelecimentos/${id}`)
      .send({ nome: `Sync CRUD editado ${suffix}` })
      .expect(200);
    await refresh();
    expect((await buscaService.obterEstabelecimentoPorId(id))?.nome).toBe(
      `Sync CRUD editado ${suffix}`,
    );

    await request(app.getHttpServer())
      .delete(`/estabelecimentos/${id}`)
      .expect(200);
    await refresh();
    expect(await buscaService.obterEstabelecimentoPorId(id)).toBeNull();
  });

  it('acha pelo termo sem acento um nome gravado com acento, no banco e no ES (RN02, QA-06 #57)', async () => {
    const created = await request(app.getHttpServer())
      .post('/estabelecimentos')
      .send({
        nome: `Clínica Açaí${suffix}`,
        tipo: 'CLINICA',
        endereco: {
          cep: '50000-000',
          logradouro: 'Rua Acento',
          numero: '1',
          cidade: 'Recife',
          estado: 'PE',
          latitude: -8.0476,
          longitude: -34.877,
        },
      })
      .expect(201);
    const id = (created.body as Estabelecimento).id;
    unitIds.push(id);
    const buscaService = app.get(BuscaService);
    await buscaService
      .obterCliente()
      .indices.refresh({ index: ALIAS_ESTABELECIMENTOS });

    const idsDa = async (query: Record<string, string | number>) => {
      const resposta = await request(app.getHttpServer())
        .get('/estabelecimentos')
        .query(query)
        .expect(200);
      return (resposta.body as { dados: Estabelecimento[] }).dados.map(
        (d) => d.id,
      );
    };

    // Sem coordenadas a busca vai ao PostgreSQL; com coordenadas, ao Elasticsearch.
    // Acento e número na MESMA palavra: o ES aceita qualquer palavra do termo, e só o número
    // já acharia o registro sem o tratamento de acento.
    const termo = `acai${suffix}`;
    expect(await idsDa({ termo })).toEqual([id]);
    expect(
      await idsDa({ termo, lat: -8.0476, lng: -34.877, raioKm: 5 }),
    ).toEqual([id]);

    await request(app.getHttpServer())
      .delete(`/estabelecimentos/${id}`)
      .expect(200);
  });

  describe('Validações HTTP da Query de Estabelecimentos (ValidationPipe - QA-06 #57)', () => {
    it('rejeita latitude fora dos limites (-90 a 90) com 400', async () => {
      await request(app.getHttpServer())
        .get('/estabelecimentos')
        .query({ lat: 95, lng: -34.88 })
        .expect(400);
    });

    it('rejeita longitude fora dos limites (-180 a 180) com 400', async () => {
      await request(app.getHttpServer())
        .get('/estabelecimentos')
        .query({ lat: -8.05, lng: 185 })
        .expect(400);
    });

    it('rejeita raioKm maior que 50 km com 400 (se @Max(50) for removido este teste falha)', async () => {
      await request(app.getHttpServer())
        .get('/estabelecimentos')
        .query({ lat: -8.05, lng: -34.88, raioKm: 55 })
        .expect(400);
    });

    it('rejeita lat sem lng com 400', async () => {
      await request(app.getHttpServer())
        .get('/estabelecimentos')
        .query({ lat: -8.05 })
        .expect(400);
    });

    it('rejeita raioKm sem coordenadas com 400', async () => {
      await request(app.getHttpServer())
        .get('/estabelecimentos')
        .query({ raioKm: 25 })
        .expect(400);
    });

    it('rejeita parâmetros não reconhecidos com 400 (whitelist)', async () => {
      await request(app.getHttpServer())
        .get('/estabelecimentos')
        .query({ parametroInexistente: 'invalido' })
        .expect(400);
    });
  });
});
