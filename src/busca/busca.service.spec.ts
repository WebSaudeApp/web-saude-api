import { BadRequestException, Logger } from '@nestjs/common';
import { errors } from '@elastic/elasticsearch';
import { ElasticsearchService } from '@nestjs/elasticsearch';
import { BuscaService } from './busca.service';
import {
  ALIAS_ESTABELECIMENTOS,
  CONFIGURACAO_INDICE_ESTABELECIMENTOS,
  INDICE_ESTABELECIMENTOS_PADRAO,
} from './constantes';
import { DocumentoEstabelecimento } from './documento-estabelecimento';

describe('BuscaService', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  const documentoValido: DocumentoEstabelecimento = {
    id: 'est-1',
    nome: 'Hospital Esperança',
    tipo: { id: 'tipo-1', nome: 'HOSPITAL' },
    endereco: {
      cep: '50070-000',
      logradouro: 'Rua do Espinheiro',
      numero: '100',
      bairro: 'Espinheiro',
      cidade: 'Recife',
      estado: 'PE',
    },
    localizacao: {
      lat: -8.0476,
      lon: -34.877,
    },
    especialidades: [{ id: 'esp-1', nome: 'Cardiologia' }],
    notaMedia: 4.8,
    totalReviews: 25,
  };

  it('retorna true quando o ping do Elasticsearch responder com sucesso', async () => {
    const elasticsearchMock = {
      ping: jest.fn().mockResolvedValue(true),
    };

    const service = new BuscaService(
      elasticsearchMock as unknown as ElasticsearchService,
    );

    const disponivel = await service.estaDisponivel();
    expect(disponivel).toBe(true);
    expect(elasticsearchMock.ping).toHaveBeenCalled();
  });

  it('retorna false quando o ping do Elasticsearch falhar', async () => {
    const elasticsearchMock = {
      ping: jest.fn().mockRejectedValue(new Error('Connection refused')),
    };

    const service = new BuscaService(
      elasticsearchMock as unknown as ElasticsearchService,
    );

    const disponivel = await service.estaDisponivel();
    expect(disponivel).toBe(false);
    expect(elasticsearchMock.ping).toHaveBeenCalled();
  });

  it('ping com prazo usa requestTimeout próprio e sem retentativas', async () => {
    const elasticsearchMock = { ping: jest.fn().mockResolvedValue(true) };
    const service = new BuscaService(
      elasticsearchMock as unknown as ElasticsearchService,
    );

    await service.estaDisponivel(1500);

    expect(elasticsearchMock.ping).toHaveBeenCalledWith(
      {},
      { requestTimeout: 1500, maxRetries: 0 },
    );
  });

  it('situacaoIndice: true = disponivel, false (404) = ausente, erro (403/timeout) = desconhecido', async () => {
    const exists = jest
      .fn()
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false)
      .mockRejectedValueOnce(
        Object.assign(new Error('security_exception'), { statusCode: 403 }),
      );
    const service = new BuscaService({
      indices: { exists },
    } as unknown as ElasticsearchService);

    await expect(service.situacaoIndice(1500)).resolves.toBe('disponivel');
    await expect(service.situacaoIndice(1500)).resolves.toBe('ausente');
    await expect(service.situacaoIndice(1500)).resolves.toBe('desconhecido');
    expect(exists).toHaveBeenCalledTimes(3);
    for (const chamada of exists.mock.calls) {
      expect(chamada).toEqual([
        { index: ALIAS_ESTABELECIMENTOS },
        { requestTimeout: 1500, maxRetries: 0 },
      ]);
    }
  });

  it('fornece acesso ao cliente do Elasticsearch', () => {
    const elasticsearchMock = {
      ping: jest.fn(),
    };

    const service = new BuscaService(
      elasticsearchMock as unknown as ElasticsearchService,
    );

    expect(service.obterCliente()).toBe(elasticsearchMock);
  });

  describe('inicializarIndice', () => {
    it('cria o índice e o alias quando nenhum dos dois existe', async () => {
      const indicesMock = {
        exists: jest.fn().mockResolvedValue(false),
        existsAlias: jest.fn().mockResolvedValue(false),
        create: jest.fn().mockResolvedValue({ acknowledged: true }),
        putAlias: jest.fn().mockResolvedValue({ acknowledged: true }),
      };

      const elasticsearchMock = {
        indices: indicesMock,
      };

      const service = new BuscaService(
        elasticsearchMock as unknown as ElasticsearchService,
      );

      const resultado = await service.inicializarIndice();

      expect(resultado).toEqual({ criado: true, aliasCriado: true });
      expect(indicesMock.exists).toHaveBeenCalledWith({
        index: INDICE_ESTABELECIMENTOS_PADRAO,
      });
      expect(indicesMock.create).toHaveBeenCalledWith({
        index: INDICE_ESTABELECIMENTOS_PADRAO,
        ...CONFIGURACAO_INDICE_ESTABELECIMENTOS,
      });
      expect(indicesMock.existsAlias).toHaveBeenCalledWith({
        name: ALIAS_ESTABELECIMENTOS,
      });
      expect(indicesMock.putAlias).toHaveBeenCalledWith({
        index: INDICE_ESTABELECIMENTOS_PADRAO,
        name: ALIAS_ESTABELECIMENTOS,
      });
    });

    it('não recria o índice nem o alias quando ambos já existem', async () => {
      const indicesMock = {
        exists: jest.fn().mockResolvedValue(true),
        existsAlias: jest.fn().mockResolvedValue(true),
        create: jest.fn(),
        putAlias: jest.fn(),
      };

      const elasticsearchMock = {
        indices: indicesMock,
      };

      const service = new BuscaService(
        elasticsearchMock as unknown as ElasticsearchService,
      );

      const resultado = await service.inicializarIndice();

      expect(resultado).toEqual({ criado: false, aliasCriado: false });
      expect(indicesMock.create).not.toHaveBeenCalled();
      expect(indicesMock.putAlias).not.toHaveBeenCalled();
    });
  });

  describe('onModuleInit', () => {
    it('inicializa o índice automaticamente se o Elasticsearch estiver disponível', async () => {
      const elasticsearchMock = {
        ping: jest.fn().mockResolvedValue(true),
        indices: {
          exists: jest.fn().mockResolvedValue(true),
          existsAlias: jest.fn().mockResolvedValue(true),
          create: jest.fn(),
          putAlias: jest.fn(),
        },
      };

      const service = new BuscaService(
        elasticsearchMock as unknown as ElasticsearchService,
      );

      const spy = jest.spyOn(service, 'inicializarIndice');
      await service.onModuleInit();

      expect(spy).toHaveBeenCalled();
    });

    it('não quebra a aplicação se o ping falhar na inicialização', async () => {
      const elasticsearchMock = {
        ping: jest.fn().mockRejectedValue(new Error('Offline')),
      };

      const service = new BuscaService(
        elasticsearchMock as unknown as ElasticsearchService,
      );

      const spy = jest.spyOn(service, 'inicializarIndice');
      await expect(service.onModuleInit()).resolves.toBeUndefined();
      expect(spy).not.toHaveBeenCalled();
    });
  });

  describe('indexarEstabelecimento (geo_point)', () => {
    it('indexa com sucesso documento contendo coordenadas válidas', async () => {
      const elasticsearchMock = {
        index: jest.fn().mockResolvedValue({ result: 'created' }),
      };

      const service = new BuscaService(
        elasticsearchMock as unknown as ElasticsearchService,
      );

      await expect(
        service.indexarEstabelecimento(documentoValido),
      ).resolves.toBeUndefined();

      expect(elasticsearchMock.index).toHaveBeenCalledWith({
        index: ALIAS_ESTABELECIMENTOS,
        id: documentoValido.id,
        document: documentoValido,
      });
    });

    it('recusa indexação e lança BadRequestException quando latitude for inválida (> 90)', async () => {
      const elasticsearchMock = {
        index: jest.fn(),
      };

      const service = new BuscaService(
        elasticsearchMock as unknown as ElasticsearchService,
      );

      const docInvalido = {
        ...documentoValido,
        localizacao: { lat: 95.5, lon: -34.877 },
      };

      await expect(
        service.indexarEstabelecimento(docInvalido),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(elasticsearchMock.index).not.toHaveBeenCalled();
    });

    it('recusa indexação quando longitude for inválida (< -180)', async () => {
      const elasticsearchMock = {
        index: jest.fn(),
      };

      const service = new BuscaService(
        elasticsearchMock as unknown as ElasticsearchService,
      );

      const docInvalido = {
        ...documentoValido,
        localizacao: { lat: -8.05, lon: -185 },
      };

      await expect(
        service.indexarEstabelecimento(docInvalido),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(elasticsearchMock.index).not.toHaveBeenCalled();
    });

    it('recusa indexação quando coordenadas forem ausentes ou não numéricas', async () => {
      const elasticsearchMock = {
        index: jest.fn(),
      };

      const service = new BuscaService(
        elasticsearchMock as unknown as ElasticsearchService,
      );

      const docInvalido = {
        ...documentoValido,
        localizacao: { lat: NaN, lon: -34.877 },
      };

      await expect(
        service.indexarEstabelecimento(docInvalido),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(elasticsearchMock.index).not.toHaveBeenCalled();
    });
  });

  describe('obterEstabelecimentoPorId e removerEstabelecimento', () => {
    it('retorna documento quando encontrado por id', async () => {
      const elasticsearchMock = {
        get: jest.fn().mockResolvedValue({ _source: documentoValido }),
      };

      const service = new BuscaService(
        elasticsearchMock as unknown as ElasticsearchService,
      );

      const doc = await service.obterEstabelecimentoPorId('est-1');
      expect(doc).toEqual(documentoValido);
    });

    it('retorna null quando get retornar status 404', async () => {
      const erro404 = { statusCode: 404 };
      const elasticsearchMock = {
        get: jest.fn().mockRejectedValue(erro404),
      };

      const service = new BuscaService(
        elasticsearchMock as unknown as ElasticsearchService,
      );

      const doc = await service.obterEstabelecimentoPorId('inexistente');
      expect(doc).toBeNull();
    });

    it('remove estabelecimento com sucesso', async () => {
      const elasticsearchMock = {
        delete: jest.fn().mockResolvedValue({ result: 'deleted' }),
      };

      const service = new BuscaService(
        elasticsearchMock as unknown as ElasticsearchService,
      );

      await expect(
        service.removerEstabelecimento('est-1'),
      ).resolves.toBeUndefined();
      expect(elasticsearchMock.delete).toHaveBeenCalledWith({
        index: ALIAS_ESTABELECIMENTOS,
        id: 'est-1',
      });
    });

    it('ignora erro 404 ao tentar remover estabelecimento inexistente', async () => {
      const erro404 = { statusCode: 404 };
      const elasticsearchMock = {
        delete: jest.fn().mockRejectedValue(erro404),
      };

      const service = new BuscaService(
        elasticsearchMock as unknown as ElasticsearchService,
      );

      await expect(
        service.removerEstabelecimento('inexistente'),
      ).resolves.toBeUndefined();
    });
  });

  describe('buscarEstabelecimentos', () => {
    it('quando o ES responde erro, loga classe, status e tipo do erro, sem os valores da consulta (BE-31 #53)', async () => {
      // Erro real do cliente: a mensagem dele repete os `reason` do ES, que podem trazer a consulta.
      const erroEs = new errors.ResponseError({
        body: {
          error: {
            type: 'search_phase_execution_exception',
            reason: 'all shards failed',
            root_cause: [
              {
                type: 'query_shard_exception',
                reason:
                  'failed to create query: termo ClinicaSigilosaQ7 em -8.05389,-34.88111 Cardiologia',
              },
            ],
          },
        },
        statusCode: 400,
        headers: {},
        warnings: null,
        meta: {} as never,
      });
      expect(erroEs.message).toContain('ClinicaSigilosaQ7');
      const service = new BuscaService({
        search: jest.fn().mockRejectedValue(erroEs),
      } as unknown as ElasticsearchService);
      const errorSpy = jest
        .spyOn(Logger.prototype, 'error')
        .mockImplementation();

      await expect(
        service.buscarEstabelecimentos({
          termo: 'ClinicaSigilosaQ7',
          especialidade: 'Cardiologia',
          localizacao: { lat: -8.05389, lon: -34.88111, raioKm: 5 },
        }),
      ).rejects.toBe(erroEs);

      expect(errorSpy).toHaveBeenCalledTimes(1);
      const [mensagem] = errorSpy.mock.calls[0] as [string];
      expect(mensagem).toBe(
        'Erro ao buscar estabelecimentos no Elasticsearch: ResponseError HTTP 400 search_phase_execution_exception',
      );
      for (const valor of [
        'ClinicaSigilosaQ7',
        '8.05389',
        '34.88111',
        'Cardiologia',
      ]) {
        expect(mensagem).not.toContain(valor);
      }
    });

    it('quando o ES está fora do ar, loga só a classe do erro de conexão (BE-31 #53)', async () => {
      const erroRede = new errors.ConnectionError(
        'connect ECONNREFUSED 10.0.0.1:9200',
      );
      const service = new BuscaService({
        search: jest.fn().mockRejectedValue(erroRede),
      } as unknown as ElasticsearchService);
      const errorSpy = jest
        .spyOn(Logger.prototype, 'error')
        .mockImplementation();

      await expect(
        service.buscarEstabelecimentos({ termo: 'ClinicaSigilosaQ7' }),
      ).rejects.toBe(erroRede);

      expect(errorSpy.mock.calls).toEqual([
        ['Erro ao buscar estabelecimentos no Elasticsearch: ConnectionError'],
      ]);
    });

    it('executa busca com filtros textuais e retorna itens formatados', async () => {
      const elasticsearchMock = {
        search: jest.fn().mockResolvedValue({
          hits: {
            total: { value: 1 },
            hits: [
              {
                _source: documentoValido,
                _score: 2.5,
              },
            ],
          },
        }),
      };

      const service = new BuscaService(
        elasticsearchMock as unknown as ElasticsearchService,
      );

      const resultado = await service.buscarEstabelecimentos({
        termo: 'clinica',
        tipo: 'HOSPITAL',
        cidade: 'Recife',
        estado: 'PE',
        especialidade: 'Cardiologia',
      });

      expect(resultado.total).toBe(1);
      expect(resultado.itens.length).toBe(1);
      expect(resultado.itens[0].estabelecimento).toEqual(documentoValido);
      expect(resultado.itens[0].score).toBe(2.5);
      expect(elasticsearchMock.search).toHaveBeenCalledWith(
        expect.objectContaining({
          index: ALIAS_ESTABELECIMENTOS,
          from: 0,
          size: 20,
        }),
      );
    });

    it('aplica geo_distance e sort por proximidade quando localizacao for fornecida', async () => {
      const elasticsearchMock = {
        search: jest.fn().mockResolvedValue({
          hits: {
            total: { value: 1 },
            hits: [
              {
                _source: documentoValido,
                _score: null,
                sort: [3.456],
              },
            ],
          },
        }),
      };

      const service = new BuscaService(
        elasticsearchMock as unknown as ElasticsearchService,
      );

      const resultado = await service.buscarEstabelecimentos({
        localizacao: {
          lat: -8.0631,
          lon: -34.8711,
          raioKm: 5,
        },
      });

      expect(resultado.total).toBe(1);
      expect(resultado.itens[0].distanciaKm).toBe(3.46);
      expect(elasticsearchMock.search).toHaveBeenCalledTimes(1);
      const chamada = elasticsearchMock.search.mock.calls[0] as [
        { sort?: Array<{ _geo_distance?: { unit?: string; order?: string } }> },
      ];
      expect(chamada[0].sort?.[0]._geo_distance?.unit).toBe('km');
      expect(chamada[0].sort?.[0]._geo_distance?.order).toBe('asc');
    });

    it('calcula paginação corretamente', async () => {
      const elasticsearchMock = {
        search: jest.fn().mockResolvedValue({
          hits: {
            total: { value: 45 },
            hits: [],
          },
        }),
      };

      const service = new BuscaService(
        elasticsearchMock as unknown as ElasticsearchService,
      );

      const resultado = await service.buscarEstabelecimentos({
        pagina: 3,
        limite: 10,
      });

      expect(resultado.total).toBe(45);
      expect(resultado.pagina).toBe(3);
      expect(resultado.totalPaginas).toBe(5);
      expect(elasticsearchMock.search).toHaveBeenCalledWith(
        expect.objectContaining({
          from: 20,
          size: 10,
        }),
      );
    });

    it('confere a consulta montada com todos os filtros combinados e raio geográfico (BE-11)', async () => {
      const elasticsearchMock = {
        search: jest.fn().mockResolvedValue({
          hits: {
            total: { value: 1 },
            hits: [
              {
                _source: documentoValido,
                sort: [2.5, 'Hospital Esperança', 'est-1'],
              },
            ],
          },
        }),
      };

      const service = new BuscaService(
        elasticsearchMock as unknown as ElasticsearchService,
      );

      await service.buscarEstabelecimentos({
        termo: 'esperança',
        tipo: 'hospital',
        especialidade: 'Cardiologia',
        cidade: 'Recife',
        estado: 'pe',
        localizacao: {
          lat: -8.0476,
          lon: -34.877,
          raioKm: 15,
        },
        pagina: 1,
        limite: 10,
      });

      expect(elasticsearchMock.search).toHaveBeenCalledTimes(1);
      type SearchCall = {
        index: string;
        from: number;
        size: number;
        query: {
          bool: {
            must: Array<{
              bool: {
                should: Array<{
                  multi_match?: { query: string; fields: string[] };
                  nested?: { path: string };
                }>;
              };
            }>;
            filter: unknown[];
          };
        };
        sort: Array<{
          _geo_distance?: { unit: string };
          [key: string]: unknown;
        }>;
      };
      const chamada = (
        elasticsearchMock.search.mock.calls[0] as [SearchCall]
      )[0];

      // 1. Índice e paginação
      expect(chamada.index).toBe(ALIAS_ESTABELECIMENTOS);
      expect(chamada.from).toBe(0);
      expect(chamada.size).toBe(10);

      // 2. Query bool
      const queryBool = chamada.query.bool;
      expect(queryBool).toBeDefined();

      // Must: termo de busca com multi_match e nested especialidades
      expect(queryBool.must).toHaveLength(1);
      const mustClause = queryBool.must[0].bool.should;
      expect(mustClause[0].multi_match?.query).toBe('esperança');
      expect(mustClause[0].multi_match?.fields).toEqual([
        'nome^3',
        'endereco.cidade^2',
        'endereco.bairro^2',
      ]);
      expect(mustClause[0].multi_match?.fields).not.toContain(
        'endereco.logradouro',
      );
      expect(
        (mustClause[0].multi_match as Record<string, unknown>)?.fuzziness,
      ).toBeUndefined();
      expect(mustClause[1].nested?.path).toBe('especialidades');

      // Filter: tipo, especialidade, cidade, estado, geo_distance
      expect(queryBool.filter).toHaveLength(5);

      // Tipo convertido para uppercase (HOSPITAL)
      expect(queryBool.filter).toContainEqual({
        term: { 'tipo.nome': 'HOSPITAL' },
      });

      // Especialidade (nested com id ou nome)
      expect(queryBool.filter).toContainEqual({
        nested: {
          path: 'especialidades',
          query: {
            bool: {
              should: [
                { term: { 'especialidades.id': 'Cardiologia' } },
                { term: { 'especialidades.nome.keyword': 'Cardiologia' } },
              ],
            },
          },
        },
      });

      // Cidade
      expect(queryBool.filter).toContainEqual({
        term: { 'endereco.cidade.keyword': 'Recife' },
      });

      // Estado convertido para uppercase (PE)
      expect(queryBool.filter).toContainEqual({
        term: { 'endereco.estado': 'PE' },
      });

      // Filtro geo_distance
      expect(queryBool.filter).toContainEqual({
        geo_distance: {
          distance: '15km',
          localizacao: {
            lat: -8.0476,
            lon: -34.877,
          },
        },
      });

      // Sort: geo_distance, nome.keyword e id
      expect(chamada.sort[0]._geo_distance).toBeDefined();
      expect(chamada.sort[0]._geo_distance?.unit).toBe('km');
      expect(chamada.sort[1]).toEqual({ 'nome.keyword': { order: 'asc' } });
      expect(chamada.sort[2]).toEqual({ id: { order: 'asc' } });
    });

    it('garante paridade BE-30: termo sem fuzziness e sem logradouro no multi_match', async () => {
      const elasticsearchMock = {
        search: jest.fn().mockResolvedValue({
          hits: { total: { value: 0 }, hits: [] },
        }),
      };

      const service = new BuscaService(
        elasticsearchMock as unknown as ElasticsearchService,
      );

      await service.buscarEstabelecimentos({
        termo: 'Rua das Flores',
      });

      const chamada = (
        elasticsearchMock.search.mock.calls[0] as Array<{
          query: {
            bool: {
              must: Array<{
                bool: {
                  should: Array<{
                    multi_match?: { fields: string[]; fuzziness?: string };
                  }>;
                };
              }>;
            };
          };
        }>
      )[0];

      const multiMatch = chamada.query.bool.must[0].bool.should[0].multi_match;
      expect(multiMatch?.fields).toEqual([
        'nome^3',
        'endereco.cidade^2',
        'endereco.bairro^2',
      ]);
      expect(multiMatch?.fields).not.toContain('endereco.logradouro');
      expect(multiMatch?.fuzziness).toBeUndefined();
    });

    it('garante paridade BE-30: filtro de cidade e especialidade usam term exato em keyword com normalizador', async () => {
      const elasticsearchMock = {
        search: jest.fn().mockResolvedValue({
          hits: { total: { value: 0 }, hits: [] },
        }),
      };

      const service = new BuscaService(
        elasticsearchMock as unknown as ElasticsearchService,
      );

      await service.buscarEstabelecimentos({
        cidade: 'São José',
        especialidade: 'Clínica',
      });

      const chamada = (
        elasticsearchMock.search.mock.calls[0] as Array<{
          query: {
            bool: {
              filter: unknown[];
            };
          };
        }>
      )[0];

      // Cidade exata com term em keyword
      expect(chamada.query.bool.filter).toContainEqual({
        term: { 'endereco.cidade.keyword': 'São José' },
      });

      // Especialidade exata com term em keyword
      expect(chamada.query.bool.filter).toContainEqual({
        nested: {
          path: 'especialidades',
          query: {
            bool: {
              should: [
                { term: { 'especialidades.id': 'Clínica' } },
                { term: { 'especialidades.nome.keyword': 'Clínica' } },
              ],
            },
          },
        },
      });
    });

    it('garante BE-30 (8d): índice não contém horarios e define normalizador_exato', () => {
      expect(
        (
          CONFIGURACAO_INDICE_ESTABELECIMENTOS.mappings.properties as Record<
            string,
            unknown
          >
        ).horarios,
      ).toBeUndefined();
      expect(
        CONFIGURACAO_INDICE_ESTABELECIMENTOS.settings.analysis.normalizer
          .normalizador_exato,
      ).toEqual({
        type: 'custom',
        filter: ['lowercase', 'asciifolding'],
      });
    });
  });
});
