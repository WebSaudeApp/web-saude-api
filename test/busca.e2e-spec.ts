import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/database/prisma.service';
import { BuscaService } from '../src/busca/busca.service';
import { ALIAS_ESTABELECIMENTOS } from '../src/busca/constantes';
import { DocumentoEstabelecimento } from '../src/busca/documento-estabelecimento';

describe('Busca (e2e / Integração Elasticsearch)', () => {
  let app: INestApplication;
  let buscaService: BuscaService;

  const runId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const docEsperanca: DocumentoEstabelecimento = {
    id: `teste-es-recife-1-${runId}`,
    nome: 'Hospital Esperança Recife',
    tipo: { id: 'tipo-hosp', nome: 'HOSPITAL' },
    endereco: {
      cep: '50070-000',
      logradouro: 'Rua do Espinheiro',
      numero: '100',
      bairro: 'Ilha do Leite',
      cidade: 'Recife',
      estado: 'PE',
    },
    localizacao: { lat: -8.0641, lon: -34.8967 },
    especialidades: [{ id: 'esp-cardio', nome: 'Cardiologia' }],
    notaMedia: 4.8,
    totalReviews: 50,
  };

  const docClinica: DocumentoEstabelecimento = {
    id: `teste-es-recife-2-${runId}`,
    nome: 'Clínica de Saúde Boa Viagem',
    tipo: { id: 'tipo-clin', nome: 'CLINICA' },
    endereco: {
      cep: '51020-000',
      logradouro: 'Avenida Boa Viagem',
      numero: '500',
      bairro: 'Boa Viagem',
      cidade: 'Recife',
      estado: 'PE',
    },
    localizacao: { lat: -8.1258, lon: -34.903 },
    especialidades: [{ id: 'esp-dermato', nome: 'Dermatologia' }],
    notaMedia: 4.6,
    totalReviews: 30,
  };

  const docCaruaru: DocumentoEstabelecimento = {
    id: `teste-es-caruaru-1-${runId}`,
    nome: 'Hospital Regional do Agreste',
    tipo: { id: 'tipo-hosp', nome: 'HOSPITAL' },
    endereco: {
      cep: '55000-000',
      logradouro: 'Rodovia BR-232',
      numero: 'KM 130',
      bairro: 'Universitário',
      cidade: 'Caruaru',
      estado: 'PE',
    },
    localizacao: { lat: -8.2833, lon: -35.9761 }, // ~120 km do Marco Zero de Recife
    especialidades: [{ id: 'esp-orto', nome: 'Ortopedia' }],
    notaMedia: 4.2,
    totalReviews: 15,
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue({
        $connect: jest.fn().mockResolvedValue(undefined),
        $disconnect: jest.fn().mockResolvedValue(undefined),
        onModuleInit: jest.fn().mockResolvedValue(undefined),
        onModuleDestroy: jest.fn().mockResolvedValue(undefined),
        isDatabaseConnected: jest.fn().mockResolvedValue(true),
      })
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    buscaService = app.get(BuscaService);

    // Garante que o índice e o alias estão inicializados no Elasticsearch
    await buscaService.inicializarIndice();

    // Indexa os 3 documentos de teste
    await buscaService.indexarEstabelecimento(docEsperanca);
    await buscaService.indexarEstabelecimento(docClinica);
    await buscaService.indexarEstabelecimento(docCaruaru);

    // Dá refresh no índice para disponibilidade imediata das consultas
    const cliente = buscaService.obterCliente();
    await cliente.indices.refresh({ index: ALIAS_ESTABELECIMENTOS });
  }, 30000);

  afterAll(async () => {
    // Limpeza dos documentos de teste. QA-07 (#58): sem `.catch` silencioso (o 404 já é
    // ignorado no serviço); o índice da execução é apagado de qualquer jeito no globalTeardown.
    try {
      if (buscaService) {
        for (const id of [
          docEsperanca.id,
          docClinica.id,
          docCaruaru.id,
          `teste-sinc-1-${runId}`,
        ]) {
          await buscaService.removerEstabelecimento(id);
        }
      }
    } finally {
      if (app) {
        await app.close();
      }
    }
  });

  it('Critério 1: recupera um estabelecimento indexado diretamente pelo id', async () => {
    const doc = await buscaService.obterEstabelecimentoPorId(docEsperanca.id);

    expect(doc).not.toBeNull();
    expect(doc?.id).toBe(docEsperanca.id);
    expect(doc?.nome).toBe(docEsperanca.nome);
    expect(doc?.localizacao).toEqual(docEsperanca.localizacao);
  });

  it('Critério 2: busca textual com termo sem acento encontra o estabelecimento correto', async () => {
    // Busca por "clinica" (sem acento) deve encontrar "Clínica de Saúde Boa Viagem"
    const resultadoClinica = await buscaService.buscarEstabelecimentos({
      termo: 'clinica',
      limite: 100,
    });

    const nomesClinica = resultadoClinica.itens.map(
      (item) => item.estabelecimento.nome,
    );
    expect(nomesClinica).toContain('Clínica de Saúde Boa Viagem');

    // Busca por "saude" (sem acento) deve encontrar a clínica
    const resultadoSaude = await buscaService.buscarEstabelecimentos({
      termo: 'saude',
      limite: 100,
    });
    const nomesSaude = resultadoSaude.itens.map(
      (item) => item.estabelecimento.nome,
    );
    expect(nomesSaude).toContain('Clínica de Saúde Boa Viagem');

    // Busca por "esperanca" (sem cedilha e sem acento) deve encontrar "Hospital Esperança Recife"
    const resultadoEsperanca = await buscaService.buscarEstabelecimentos({
      termo: 'esperanca',
    });
    const nomesEsperanca = resultadoEsperanca.itens.map(
      (item) => item.estabelecimento.nome,
    );
    expect(nomesEsperanca).toContain('Hospital Esperança Recife');
  });

  it('Critério 3: consulta geo_distance devolve apenas estabelecimentos dentro do raio e exclui os de fora', async () => {
    // Coordenadas do Marco Zero de Recife (lat: -8.0631, lon: -34.8711)
    // Esperança fica a ~2.8 km, Boa Viagem a ~7.8 km, Caruaru a ~120 km
    const resultadoRaio10Km = await buscaService.buscarEstabelecimentos({
      localizacao: {
        lat: -8.0631,
        lon: -34.8711,
        raioKm: 10,
      },
    });

    const idsRetornados = resultadoRaio10Km.itens.map(
      (item) => item.estabelecimento.id,
    );

    // Devem estar dentro do raio de 10 km:
    expect(idsRetornados).toContain(docEsperanca.id);
    expect(idsRetornados).toContain(docClinica.id);

    // NÃO deve estar dentro do raio de 10 km (Caruaru fica a ~120 km):
    expect(idsRetornados).not.toContain(docCaruaru.id);

    // Valida que a distância calculada está presente e ordenada.
    // Não fixa as posições 0 e 1: três documentos de test/paridade-busca.e2e-spec.ts, no mesmo
    // índice, empatam a 1,72 km do Marco Zero e podem vir antes destes (CI vermelho em 26c9d1d).
    expect(resultadoRaio10Km.itens.length).toBeGreaterThanOrEqual(2);
    resultadoRaio10Km.itens.forEach((item) => {
      expect(item.distanciaKm).toBeDefined();
      expect(typeof item.distanciaKm).toBe('number');
    });
    for (let i = 0; i < resultadoRaio10Km.itens.length - 1; i++) {
      expect(resultadoRaio10Km.itens[i].distanciaKm).toBeLessThanOrEqual(
        resultadoRaio10Km.itens[i + 1].distanciaKm!,
      );
    }
    const idxEsperanca = resultadoRaio10Km.itens.findIndex(
      (i) => i.estabelecimento.id === docEsperanca.id,
    );
    const idxClinica = resultadoRaio10Km.itens.findIndex(
      (i) => i.estabelecimento.id === docClinica.id,
    );
    expect(idxEsperanca).toBeGreaterThanOrEqual(0);
    expect(idxClinica).toBeGreaterThanOrEqual(0);
    expect(idxEsperanca).toBeLessThan(idxClinica);
  });

  it('Critério 3 (raio reduzido): consulta com raio de 5 km devolve apenas o hospital mais próximo', async () => {
    // Marco Zero de Recife com raio de 5 km:
    // Hospital Esperança (~2.8 km) entra; Clínica Boa Viagem (~7.8 km) e Caruaru (~120 km) saem.
    const resultadoRaio5Km = await buscaService.buscarEstabelecimentos({
      localizacao: {
        lat: -8.0631,
        lon: -34.8711,
        raioKm: 5,
      },
    });

    const idsRetornados = resultadoRaio5Km.itens.map(
      (item) => item.estabelecimento.id,
    );

    expect(idsRetornados).toContain(docEsperanca.id);
    expect(idsRetornados).not.toContain(docClinica.id);
    expect(idsRetornados).not.toContain(docCaruaru.id);

    // A distância deve ser de aproximadamente 2.82 km
    const itemEsperanca = resultadoRaio5Km.itens.find(
      (i) => i.estabelecimento.id === docEsperanca.id,
    );
    expect(itemEsperanca?.distanciaKm).toBeCloseTo(2.82, 1);
  });

  describe('Filtros Combinados com Raio Geográfico (BE-11)', () => {
    it('filtra por tipo combinado ao raio geográfico', async () => {
      // No raio de 10 km há o Hospital Esperança e a Clínica Boa Viagem.
      // Filtrando por tipo "HOSPITAL", a Clínica Boa Viagem deve ser excluída.
      const busca = await buscaService.buscarEstabelecimentos({
        tipo: 'HOSPITAL',
        localizacao: {
          lat: -8.0631,
          lon: -34.8711,
          raioKm: 10,
        },
      });

      const ids = busca.itens.map((i) => i.estabelecimento.id);
      expect(ids).toContain(docEsperanca.id);
      expect(ids).not.toContain(docClinica.id);
      expect(ids).not.toContain(docCaruaru.id);
    });

    it('filtra por especialidade combinada ao raio geográfico', async () => {
      // No raio de 10 km, apenas a Clínica Boa Viagem possui a especialidade "Dermatologia".
      const busca = await buscaService.buscarEstabelecimentos({
        especialidade: 'Dermatologia',
        localizacao: {
          lat: -8.0631,
          lon: -34.8711,
          raioKm: 10,
        },
      });

      const ids = busca.itens.map((i) => i.estabelecimento.id);
      expect(ids).toContain(docClinica.id);
      expect(ids).not.toContain(docEsperanca.id);
    });

    it('retorna lista vazia sem erro quando o tipo não existe no raio (RN05)', async () => {
      const busca = await buscaService.buscarEstabelecimentos({
        tipo: 'LABORATORIO',
        localizacao: {
          lat: -8.0631,
          lon: -34.8711,
          raioKm: 10,
        },
      });

      expect(busca.itens).toEqual([]);
      expect(busca.total).toBe(0);
    });

    it('retorna lista vazia sem erro quando a especialidade não existe no raio (RN06)', async () => {
      const busca = await buscaService.buscarEstabelecimentos({
        especialidade: 'Neurocirurgia Espacial',
        localizacao: {
          lat: -8.0631,
          lon: -34.8711,
          raioKm: 10,
        },
      });

      expect(busca.itens).toEqual([]);
      expect(busca.total).toBe(0);
    });
  });

  describe('Indexação direta no Elasticsearch via BuscaService (não passa pelo Postgres; a propagação do CRUD é coberta em estabelecimentos.e2e-spec)', () => {
    it('cadastra/atualiza estabelecimento no índice e reflete nas buscas', async () => {
      const docNovo: DocumentoEstabelecimento = {
        id: `teste-sinc-1-${runId}`,
        nome: 'Posto de Saúde Santo Amaro',
        tipo: { id: 'tipo-posto', nome: 'POSTO' },
        endereco: {
          cep: '50100-000',
          logradouro: 'Rua do Pombal',
          numero: '30',
          cidade: 'Recife',
          estado: 'PE',
        },
        localizacao: { lat: -8.0505, lon: -34.8825 },
        especialidades: [{ id: 'esp-clin', nome: 'Clínica Geral' }],
      };

      await buscaService.indexarEstabelecimento(docNovo);
      await buscaService
        .obterCliente()
        .indices.refresh({ index: ALIAS_ESTABELECIMENTOS });

      const busca = await buscaService.buscarEstabelecimentos({
        termo: 'Santo Amaro',
      });
      const ids = busca.itens.map((i) => i.estabelecimento.id);
      expect(ids).toContain(docNovo.id);

      // Edição de dados (nome e especialidade)
      const docAtualizado = {
        ...docNovo,
        nome: 'Centro de Saúde Especializado Santo Amaro',
        especialidades: [
          { id: 'esp-clin', nome: 'Clínica Geral' },
          { id: 'esp-ped', nome: 'Pediatria' },
        ],
      };
      await buscaService.indexarEstabelecimento(docAtualizado);
      await buscaService
        .obterCliente()
        .indices.refresh({ index: ALIAS_ESTABELECIMENTOS });

      const buscaEditado = await buscaService.buscarEstabelecimentos({
        termo: 'Pediatria',
      });
      const idsEditado = buscaEditado.itens.map((i) => i.estabelecimento.id);
      expect(idsEditado).toContain(docNovo.id);

      // Exclusão do estabelecimento: deve sumir da busca
      await buscaService.removerEstabelecimento(docNovo.id);
      await buscaService
        .obterCliente()
        .indices.refresh({ index: ALIAS_ESTABELECIMENTOS });

      const docExcluido = await buscaService.obterEstabelecimentoPorId(
        docNovo.id,
      );
      expect(docExcluido).toBeNull();

      const buscaAposExclusao = await buscaService.buscarEstabelecimentos({
        termo: 'Santo Amaro',
      });
      const idsAposExclusao = buscaAposExclusao.itens.map(
        (i) => i.estabelecimento.id,
      );
      expect(idsAposExclusao).not.toContain(docNovo.id);
    });
  });
});
