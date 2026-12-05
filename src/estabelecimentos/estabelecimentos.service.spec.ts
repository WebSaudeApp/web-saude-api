import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { DiaSemana, Prisma } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { BuscaService } from '../busca/busca.service';
import { BuscarEstabelecimentosDto } from './dto/buscar-estabelecimentos.dto';
import { DefinirHorariosDto } from './dto/definir-horarios.dto';
import { EstabelecimentosService } from './estabelecimentos.service';
import { errors } from '@elastic/elasticsearch';

describe('EstabelecimentosService', () => {
  const count = jest.fn<(args: unknown) => Promise<number>>(() =>
    Promise.resolve(0),
  );
  const findMany = jest.fn<(args: unknown) => Promise<unknown[]>>(() =>
    Promise.resolve([]),
  );
  const createEstabelecimento = jest.fn<(args: unknown) => Promise<unknown>>(
    () => Promise.resolve({ id: 'estabelecimento-1' }),
  );
  const updateEstabelecimento = jest.fn<(args: unknown) => Promise<unknown>>(
    () => Promise.resolve({ id: 'estabelecimento-1' }),
  );
  const deleteEstabelecimento = jest.fn<(args: unknown) => Promise<unknown>>(
    () => Promise.resolve({ id: 'estabelecimento-1' }),
  );
  const deleteEndereco = jest.fn<(args: unknown) => Promise<unknown>>(() =>
    Promise.resolve({ id: 'endereco-1' }),
  );
  const findFirstTipo = jest.fn<(args: unknown) => Promise<unknown>>(() =>
    Promise.resolve({ id: 'tipo-1', nome: 'HOSPITAL' }),
  );
  const findUnique = jest.fn<(args: unknown) => Promise<unknown>>(() =>
    Promise.resolve(null),
  );
  const queryRaw = jest.fn<
    (query: Prisma.Sql) => Promise<Array<{ id: string }>>
  >(() => Promise.resolve([]));
  const prisma = {
    estabelecimento: {
      count,
      findMany,
      findUnique,
      create: createEstabelecimento,
      update: updateEstabelecimento,
      delete: deleteEstabelecimento,
    },
    endereco: {
      delete: deleteEndereco,
    },
    tipoEstabelecimento: {
      findFirst: findFirstTipo,
    },
    especialidade: { count: jest.fn(() => Promise.resolve(1)) },
    estabelecimentoEspecialidade: {
      deleteMany: jest.fn(() => Promise.resolve({ count: 0 })),
      createMany: jest.fn(() => Promise.resolve({ count: 1 })),
    },
    horarioFuncionamento: {
      deleteMany: jest.fn(() => Promise.resolve({ count: 0 })),
      createMany: jest.fn(() => Promise.resolve({ count: 1 })),
    },
    $queryRaw: queryRaw,
    $transaction: jest.fn((operations: Promise<unknown>[]) =>
      Promise.all(operations),
    ),
  } as unknown as PrismaService;
  const indexarEstabelecimento = jest.fn<(args: unknown) => Promise<void>>(() =>
    Promise.resolve(),
  );
  const removerEstabelecimento = jest.fn<(args: unknown) => Promise<void>>(() =>
    Promise.resolve(),
  );
  const obterCliente = jest.fn(() => ({
    indices: {
      refresh: jest.fn<() => Promise<void>>(() => Promise.resolve()),
    },
  }));
  const buscarEstabelecimentos = jest.fn<
    (params?: unknown) => Promise<{
      itens: Array<{
        estabelecimento: { id: string; [key: string]: unknown };
        distanciaKm?: number;
      }>;
      total: number;
      pagina: number;
      totalPaginas: number;
    }>
  >(() =>
    Promise.resolve({
      itens: [],
      total: 0,
      pagina: 1,
      totalPaginas: 0,
    }),
  );
  const buscaService = {
    indexarEstabelecimento,
    removerEstabelecimento,
    buscarEstabelecimentos,
    obterCliente,
  } as unknown as BuscaService;
  const service = new EstabelecimentosService(prisma, buscaService);

  const estabelecimento = {
    id: 'estabelecimento-1',
    nome: 'Hospital São João',
    tipo: { id: 'tipo-1', nome: 'HOSPITAL' },
    endereco: {
      id: 'endereco-1',
      cep: '50000000',
      logradouro: 'Rua das Flores',
      numero: '100',
      complemento: null,
      bairro: 'São João',
      cidade: 'Recife',
      estado: 'PE',
      latitude: -8.05,
      longitude: -34.9,
    },
    contatos: [{ id: 'contato-1', tipo: 'TELEFONE', valor: '8133334444' }],
    especialidades: [
      {
        especialidade: { id: 'especialidade-1', nome: 'Cardiologia' },
      },
    ],
    horarios: [],
    midias: [{ id: 'midia-1', tipo: 'FOTO', url: '/foto.jpg', legenda: null }],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    count.mockReset().mockResolvedValue(0);
    findMany.mockReset().mockResolvedValue([]);
    queryRaw.mockReset().mockResolvedValue([]);
    findUnique.mockReset().mockResolvedValue(null);
    createEstabelecimento
      .mockReset()
      .mockResolvedValue({ id: 'estabelecimento-1' });
    updateEstabelecimento
      .mockReset()
      .mockResolvedValue({ id: 'estabelecimento-1' });
    deleteEstabelecimento
      .mockReset()
      .mockResolvedValue({ id: 'estabelecimento-1' });
    deleteEndereco.mockReset().mockResolvedValue({ id: 'endereco-1' });
    findFirstTipo
      .mockReset()
      .mockResolvedValue({ id: 'tipo-1', nome: 'HOSPITAL' });
    indexarEstabelecimento.mockReset().mockResolvedValue(undefined);
    removerEstabelecimento.mockReset().mockResolvedValue(undefined);
    buscarEstabelecimentos.mockReset();
  });

  it('devolve o resultado com a paginação padrão e os campos dos models (RN07, RN08, RN11)', async () => {
    count.mockResolvedValue(21);
    findMany.mockResolvedValue([estabelecimento]);

    const result = await service.search(new BuscarEstabelecimentosDto());

    expect(count).toHaveBeenCalledWith({ where: {} });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {},
        orderBy: [{ nome: 'asc' }, { id: 'asc' }],
        skip: 0,
        take: 20,
      }),
    );
    expect(result.dados).toHaveLength(1);
    expect(result.dados[0]).toMatchObject({
      id: estabelecimento.id,
      nome: estabelecimento.nome,
      endereco: {
        latitude: -8.05,
        longitude: -34.9,
      },
      especialidades: [{ id: 'especialidade-1', nome: 'Cardiologia' }],
      midias: estabelecimento.midias,
    });
    expect(result.paginacao).toEqual({
      pagina: 1,
      limite: 20,
      total: 21,
      totalPaginas: 2,
      temMais: true,
    });
    expect(result.dados[0]).not.toHaveProperty('notaMedia');
    expect(queryRaw).not.toHaveBeenCalled();
  });

  it('combina os filtros, normaliza o texto e compara o tipo como CLINICA (RN05, RN08)', async () => {
    queryRaw.mockResolvedValue([{ id: estabelecimento.id }]);
    findMany.mockResolvedValue([estabelecimento]);
    count.mockResolvedValue(1);

    const query = Object.assign(new BuscarEstabelecimentosDto(), {
      termo: 'São João',
      tipo: 'clinica',
      especialidade: 'Cardiologia',
      cidade: 'Recife',
      estado: 'pe',
      pagina: 1,
      limite: 5,
    });
    const result = await service.search(query);

    expect(queryRaw).toHaveBeenCalledTimes(1);
    const sql = queryRaw.mock.calls[0][0];
    expect(sql.values).toEqual(
      expect.arrayContaining([
        'sao joao',
        'recife',
        'Cardiologia',
        'cardiologia',
      ]),
    );
    expect(count).toHaveBeenCalledWith({
      where: {
        tipo: { nome: { equals: 'CLINICA', mode: 'insensitive' } },
        id: { in: [estabelecimento.id] },
        endereco: { estado: { equals: 'pe', mode: 'insensitive' } },
      },
    });
    expect(result.paginacao).toEqual({
      pagina: 1,
      limite: 5,
      total: 1,
      totalPaginas: 1,
      temMais: false,
    });
  });

  it('devolve lista vazia e zero páginas quando nenhum estabelecimento atende ao filtro (E1)', async () => {
    const result = await service.search(
      Object.assign(new BuscarEstabelecimentosDto(), { pagina: 3, limite: 10 }),
    );

    expect(result).toEqual({
      dados: [],
      paginacao: {
        pagina: 3,
        limite: 10,
        total: 0,
        totalPaginas: 0,
        temMais: false,
      },
    });
  });

  it('devolve lista vazia mantendo o total real quando a página passa da última (E5)', async () => {
    count.mockResolvedValue(15);
    findMany.mockResolvedValue([]);

    const result = await service.search(
      Object.assign(new BuscarEstabelecimentosDto(), { pagina: 3, limite: 10 }),
    );

    expect(result.dados).toEqual([]);
    expect(result.paginacao).toEqual({
      pagina: 3,
      limite: 10,
      total: 15,
      totalPaginas: 2,
      temMais: false,
    });
  });

  it('filtra a especialidade pelo id quando ele é enviado (A2, RN06)', async () => {
    const query = Object.assign(new BuscarEstabelecimentosDto(), {
      especialidade: 'especialidade-uuid-1',
    });

    await service.search(query);

    expect(queryRaw).toHaveBeenCalled();
    const sql = queryRaw.mock.calls[0][0];
    expect(sql.values).toContain('especialidade-uuid-1');
  });

  it('lança erro interno quando a consulta ao banco falha (E6)', async () => {
    findMany.mockRejectedValue(new Error('Banco de dados fora do ar'));

    await expect(
      service.search(new BuscarEstabelecimentosDto()),
    ).rejects.toThrow('Banco de dados fora do ar');
  });

  it('devolve o estabelecimento completo quando o id existe (passo 11, RN11, RN12)', async () => {
    const horario = {
      id: 'horario-1',
      diaSemana: 'SEGUNDA',
      horaAbertura: new Date('1970-01-01T08:00:00.000Z'),
      horaFechamento: new Date('1970-01-01T18:00:00.000Z'),
      atende24h: false,
    };
    findUnique.mockResolvedValue({ ...estabelecimento, horarios: [horario] });

    const result = await service.findOne(estabelecimento.id);

    expect(findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: estabelecimento.id } }),
    );
    expect(result).toMatchObject({
      id: estabelecimento.id,
      nome: estabelecimento.nome,
      endereco: {
        cidade: 'Recife',
        latitude: -8.05,
        longitude: -34.9,
      },
      especialidades: [{ id: 'especialidade-1', nome: 'Cardiologia' }],
      midias: estabelecimento.midias,
      horarios: [
        {
          id: 'horario-1',
          diaSemana: 'SEGUNDA',
          horaAbertura: '08:00',
          horaFechamento: '18:00',
          atende24h: false,
        },
      ],
    });
  });

  it('lança 404 quando o id do estabelecimento não existe (E8)', async () => {
    findUnique.mockResolvedValue(null);

    await expect(service.findOne('nao-existe')).rejects.toThrow(
      new NotFoundException('Estabelecimento não encontrado.'),
    );
  });

  it('devolve lista vazia, sem erro, quando o tipo não existe, como LABORATORIO (RN05, E1, CA07)', async () => {
    count.mockResolvedValue(0);
    findMany.mockResolvedValue([]);

    const query = Object.assign(new BuscarEstabelecimentosDto(), {
      tipo: 'LABORATORIO',
    });

    const result = await service.search(query);

    expect(result).toEqual({
      dados: [],
      paginacao: {
        pagina: 1,
        limite: 20,
        total: 0,
        totalPaginas: 0,
        temMais: false,
      },
    });
  });

  it('devolve lista vazia quando a especialidade não corresponde a nenhum registro (RN06, E1)', async () => {
    queryRaw.mockResolvedValue([]);
    count.mockResolvedValue(0);
    findMany.mockResolvedValue([]);

    const query = Object.assign(new BuscarEstabelecimentosDto(), {
      especialidade: 'Especialidade Inexistente',
    });

    const result = await service.search(query);

    expect(queryRaw).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      dados: [],
      paginacao: {
        pagina: 1,
        limite: 20,
        total: 0,
        totalPaginas: 0,
        temMais: false,
      },
    });
  });

  it('busca por parte do termo ou pelo bairro ignorando maiúsculas e acentos (RN02, RN03, CA02, CA10)', async () => {
    queryRaw.mockResolvedValue([{ id: estabelecimento.id }]);
    count.mockResolvedValue(1);
    findMany.mockResolvedValue([estabelecimento]);

    const query = Object.assign(new BuscarEstabelecimentosDto(), {
      termo: 'Boa Viagem',
      cidade: 'São Paulo',
    });

    const result = await service.search(query);

    expect(queryRaw).toHaveBeenCalledTimes(1);
    const sql = queryRaw.mock.calls[0][0];
    expect(sql.values).toEqual(
      expect.arrayContaining(['boa viagem', 'sao paulo']),
    );
    expect(result.dados).toHaveLength(1);
  });

  it('garante paridade BE-30: busca no SQL usa unaccent e normaliza maiúsculas acentuadas e NFD', async () => {
    queryRaw.mockResolvedValue([{ id: estabelecimento.id }]);
    count.mockResolvedValue(1);
    findMany.mockResolvedValue([estabelecimento]);

    // String decomposta (NFD) com maiúsculas acentuadas
    const cidadeNfd = 'SÃO JOSÉ'.normalize('NFD');
    const termoNfd = 'CLÍNICA MÉDICA'.normalize('NFD');

    const query = Object.assign(new BuscarEstabelecimentosDto(), {
      termo: termoNfd,
      cidade: cidadeNfd,
    });

    await service.search(query);

    expect(queryRaw).toHaveBeenCalledTimes(1);
    const sql = queryRaw.mock.calls[0][0];
    const sqlTexto = sql.strings.join(' ');

    // Deve usar a extensão unaccent e lower em CADA coluna comparada com o termo: conferir só
    // "unaccent(lower(" em algum lugar deixava passar tirar o unaccent do nome (QA-06 #57).
    expect(sqlTexto).toContain('strpos(unaccent(lower(e."nome")),');
    expect(sqlTexto).toContain('strpos(unaccent(lower(a."cidade")),');
    expect(sqlTexto).toContain('strpos(unaccent(lower(a."bairro")),');
    expect(sqlTexto).toContain('unaccent(lower(a."cidade")) =');
    expect(sqlTexto).not.toContain('translate(');

    // Valores normalizados no JavaScript para NFC/sem diacríticos
    expect(sql.values).toEqual(
      expect.arrayContaining(['clinica medica', 'sao jose']),
    );
  });

  it('calcula a paginação na última página parcial com 23 itens (RN08, A3, A4, CA06)', async () => {
    count.mockResolvedValue(23);
    findMany.mockResolvedValue([
      estabelecimento,
      { ...estabelecimento, id: 'estabelecimento-2' },
      { ...estabelecimento, id: 'estabelecimento-3' },
    ]);

    const query = Object.assign(new BuscarEstabelecimentosDto(), {
      pagina: 3,
      limite: 10,
    });

    const result = await service.search(query);

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 20,
        take: 10,
      }),
    );
    expect(result.dados).toHaveLength(3);
    expect(result.paginacao).toEqual({
      pagina: 3,
      limite: 10,
      total: 23,
      totalPaginas: 3,
      temMais: false,
    });
  });

  describe('Sincronização no Ciclo de Vida: create, update, remove, especialidades e horários (BE-15 / QA-06)', () => {
    it('executa indexação no Elasticsearch ao criar estabelecimento (create)', async () => {
      // O banco só conhece o id recém-criado: indexar qualquer outro id não acha o registro.
      createEstabelecimento.mockResolvedValue({ id: 'novo-id' });
      findUnique.mockImplementation((args) =>
        Promise.resolve(
          (args as { where: { id: string } }).where.id === 'novo-id'
            ? { ...estabelecimento, id: 'novo-id' }
            : null,
        ),
      );

      await service.create({
        nome: 'Novo Hospital',
        tipo: 'HOSPITAL',
        endereco: {
          logradouro: 'Rua das Flores',
          numero: '123',
          bairro: 'Centro',
          cidade: 'Recife',
          estado: 'PE',
          cep: '50000-000',
          latitude: -8.05,
          longitude: -34.88,
        },
      });

      expect(createEstabelecimento).toHaveBeenCalledTimes(1);
      expect(indexarEstabelecimento).toHaveBeenCalledTimes(1);
      expect(indexarEstabelecimento).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'novo-id',
          nome: estabelecimento.nome,
        }),
      );
    });

    it('executa reindexação no Elasticsearch ao atualizar estabelecimento (update)', async () => {
      findUnique.mockResolvedValue(estabelecimento);

      await service.update(estabelecimento.id, {
        nome: 'Hospital Atualizado',
      });

      expect(updateEstabelecimento).toHaveBeenCalledTimes(1);
      expect(indexarEstabelecimento).toHaveBeenCalledWith(
        expect.objectContaining({
          id: estabelecimento.id,
        }),
      );
      // Banco antes do índice: indexar antes do update gravaria a versão antiga no ES.
      expect(updateEstabelecimento.mock.invocationCallOrder[0]).toBeLessThan(
        indexarEstabelecimento.mock.invocationCallOrder[0],
      );
    });

    it('reindexa no Elasticsearch ao definir especialidades (setSpecialties)', async () => {
      findUnique.mockResolvedValue(estabelecimento);

      await service.setSpecialties(estabelecimento.id, {
        especialidadeIds: ['especialidade-1'],
      });

      expect(indexarEstabelecimento).toHaveBeenCalledWith(
        expect.objectContaining({ id: estabelecimento.id }),
      );
    });

    it('reindexa no Elasticsearch ao definir horários (setOpeningHours)', async () => {
      findUnique.mockResolvedValue(estabelecimento);

      const dto: DefinirHorariosDto = {
        horarios: [
          {
            diaSemana: DiaSemana.SEGUNDA,
            horaAbertura: '08:00',
            horaFechamento: '18:00',
          },
        ],
      };
      await service.setOpeningHours(estabelecimento.id, dto);

      expect(indexarEstabelecimento).toHaveBeenCalledWith(
        expect.objectContaining({ id: estabelecimento.id }),
      );
    });

    it('executa remoção no Elasticsearch ao remover estabelecimento (remove)', async () => {
      findUnique.mockResolvedValue(estabelecimento);

      await service.remove(estabelecimento.id);

      expect(deleteEstabelecimento).toHaveBeenCalledWith({
        where: { id: estabelecimento.id },
      });
      expect(removerEstabelecimento).toHaveBeenCalledWith(estabelecimento.id);
      // Banco antes do índice: se o delete falhar, o registro não pode sumir só da busca.
      expect(deleteEstabelecimento.mock.invocationCallOrder[0]).toBeLessThan(
        removerEstabelecimento.mock.invocationCallOrder[0],
      );
    });
  });

  describe('Sincronização com o Elasticsearch (BE-15)', () => {
    it('sincroniza o estabelecimento com o Elasticsearch com sucesso', async () => {
      findUnique.mockResolvedValue(estabelecimento);

      await service.sincronizarComElasticsearch(estabelecimento.id);

      expect(indexarEstabelecimento).toHaveBeenCalledWith(
        expect.objectContaining({
          id: estabelecimento.id,
          nome: estabelecimento.nome,
          localizacao: {
            lat: estabelecimento.endereco.latitude,
            lon: estabelecimento.endereco.longitude,
          },
        }),
      );
    });

    it('não lança erro quando a indexação no Elasticsearch falha (resiliência / tolerância a falhas)', async () => {
      findUnique.mockResolvedValue(estabelecimento);
      indexarEstabelecimento.mockRejectedValue(
        new Error('Elasticsearch fora do ar'),
      );

      await expect(
        service.sincronizarComElasticsearch(estabelecimento.id),
      ).resolves.toBeUndefined();
    });

    it('remove o estabelecimento do Elasticsearch com sucesso', async () => {
      await service.removerDoElasticsearch(estabelecimento.id);

      expect(removerEstabelecimento).toHaveBeenCalledWith(estabelecimento.id);
    });

    it('não lança erro quando a remoção no Elasticsearch falha', async () => {
      removerEstabelecimento.mockRejectedValue(
        new Error('Elasticsearch fora do ar'),
      );

      await expect(
        service.removerDoElasticsearch(estabelecimento.id),
      ).resolves.toBeUndefined();
    });

    it('reindexa todos os estabelecimentos do banco com sucesso (BE-16)', async () => {
      findMany.mockResolvedValue([
        { id: 'estabelecimento-1' },
        { id: 'estabelecimento-2' },
      ]);
      findUnique.mockResolvedValue(estabelecimento);
      indexarEstabelecimento.mockResolvedValue(undefined);

      const resultado = await service.reindexarTodos();

      expect(resultado).toEqual({
        total: 2,
        indexados: 2,
        erros: 0,
        falhas: [],
      });
      expect(indexarEstabelecimento).toHaveBeenCalledTimes(2);
    });

    it('registra falha individual e continua reindexando os demais estabelecimentos', async () => {
      findMany.mockResolvedValue([
        { id: 'estabelecimento-1' },
        { id: 'estabelecimento-2' },
      ]);
      findUnique
        .mockResolvedValueOnce(estabelecimento)
        .mockRejectedValueOnce(new Error('Erro no estabelecimento 2'));

      const resultado = await service.reindexarTodos();

      expect(resultado.total).toBe(2);
      expect(resultado.indexados).toBe(1);
      expect(resultado.erros).toBe(1);
      expect(resultado.falhas).toHaveLength(1);
      expect(resultado.falhas[0].id).toBe('estabelecimento-2');
    });
  });

  describe('search por proximidade geográfica (BE-09)', () => {
    const estabelecimento2 = {
      ...estabelecimento,
      id: 'estabelecimento-2',
      nome: 'Clínica Boa Vista',
    };

    beforeEach(() => {
      buscarEstabelecimentos.mockReset();
      findMany.mockReset();
    });

    it('busca por proximidade geográfica retornando lista ordenada com distanciaKm arredondada', async () => {
      buscarEstabelecimentos.mockResolvedValue({
        itens: [
          {
            estabelecimento: { id: 'estabelecimento-1' },
            distanciaKm: 1.234,
          },
          {
            estabelecimento: { id: 'estabelecimento-2' },
            distanciaKm: 5.678,
          },
        ],
        total: 2,
        pagina: 1,
        totalPaginas: 1,
      });

      findMany.mockResolvedValue([estabelecimento2, estabelecimento]);

      const resultado = await service.search({
        lat: -8.05389,
        lng: -34.88111,
        raioKm: 10,
      } as BuscarEstabelecimentosDto);

      expect(buscarEstabelecimentos).toHaveBeenCalledWith(
        expect.objectContaining({
          localizacao: {
            lat: -8.05389,
            lon: -34.88111,
            raioKm: 10,
          },
        }),
      );

      // Confere ordem exata do Elasticsearch e distanciaKm com 1 casa decimal
      expect(resultado.dados).toHaveLength(2);
      expect(resultado.dados[0].id).toBe('estabelecimento-1');
      expect(
        (resultado.dados[0] as unknown as { distanciaKm: number }).distanciaKm,
      ).toBe(1.2);
      expect(resultado.dados[1].id).toBe('estabelecimento-2');
      expect(
        (resultado.dados[1] as unknown as { distanciaKm: number }).distanciaKm,
      ).toBe(5.7);
      expect(resultado.paginacao.total).toBe(2);
    });

    it('retorna lista vazia quando nenhum estabelecimento está no raio', async () => {
      buscarEstabelecimentos.mockResolvedValue({
        itens: [],
        total: 0,
        pagina: 1,
        totalPaginas: 0,
      });

      const resultado = await service.search({
        lat: -8.05,
        lng: -34.88,
      } as BuscarEstabelecimentosDto);

      expect(resultado.dados).toEqual([]);
      expect(resultado.paginacao.total).toBe(0);
      expect(resultado.paginacao.totalPaginas).toBe(0);
      expect(findMany).not.toHaveBeenCalled();
    });

    it('rejeita lat sem lng com erro 400', async () => {
      await expect(
        service.search({ lat: -8.05 } as BuscarEstabelecimentosDto),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejeita lng sem lat com erro 400', async () => {
      await expect(
        service.search({ lng: -34.88 } as BuscarEstabelecimentosDto),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejeita raioKm sem coordenadas com erro 400', async () => {
      await expect(
        service.search({ raioKm: 15 } as BuscarEstabelecimentosDto),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    const erroConexaoES = () =>
      new errors.ConnectionError('connect ECONNREFUSED 127.0.0.1:9200', {
        meta: {},
      } as never);

    it('executa fallback no PostgreSQL e preserva a ordem de proximidade do SQL, não a do findMany (BE-28)', async () => {
      buscarEstabelecimentos.mockRejectedValue(erroConexaoES());

      // O SQL já devolve ordenado por distância real: o 2 (0,3 km) antes do 1 (2,2 km).
      queryRaw.mockResolvedValueOnce([{ total: 2 }]).mockResolvedValueOnce([
        { id: 'estabelecimento-2', distancia: 0.3 },
        { id: 'estabelecimento-1', distancia: 2.2 },
      ]);

      // O findMany devolve em ordem INVERTIDA: se a reordenação sumir, o teste fica vermelho.
      findMany.mockResolvedValue([
        estabelecimento,
        { ...estabelecimento, id: 'estabelecimento-2', nome: 'Hospital B' },
      ]);

      const resultado = await service.search({
        lat: -8.05,
        lng: -34.88,
      } as BuscarEstabelecimentosDto);

      expect(resultado.paginacao.total).toBe(2);
      expect(resultado.dados.map((d) => d.id)).toEqual([
        'estabelecimento-2',
        'estabelecimento-1',
      ]);
      expect(resultado.dados.map((d) => d.distanciaKm)).toEqual([0.3, 2.2]);
    });

    it('ordena o fallback pela expressão de distância, nunca pelo alias arredondado', async () => {
      buscarEstabelecimentos.mockRejectedValue(erroConexaoES());
      queryRaw
        .mockResolvedValueOnce([{ total: 1 }])
        .mockResolvedValueOnce([{ id: 'estabelecimento-1', distancia: 2.2 }]);
      findMany.mockResolvedValue([estabelecimento]);

      await service.search({
        lat: -8.05,
        lng: -34.88,
      } as BuscarEstabelecimentosDto);

      const sqlLista = queryRaw.mock.calls[1][0].sql;
      expect(sqlLista).not.toMatch(/ORDER BY\s+distancia/);
      expect(sqlLista).toMatch(/ORDER BY\s+\(\s*6371/);
      expect(sqlLista).toMatch(/"latitude" BETWEEN/);
      expect(sqlLista).toMatch(/"longitude" BETWEEN/);
    });

    it('cai no fallback quando o índice ainda não existe (404 index_not_found, antes do es:init)', async () => {
      buscarEstabelecimentos.mockRejectedValue(
        new errors.ResponseError({
          statusCode: 404,
          body: { error: { type: 'index_not_found_exception' } },
          headers: {},
          meta: {} as never,
          warnings: null,
        }),
      );
      queryRaw
        .mockResolvedValueOnce([{ total: 1 }])
        .mockResolvedValueOnce([{ id: 'estabelecimento-1', distancia: 2.2 }]);
      findMany.mockResolvedValue([estabelecimento]);

      const resultado = await service.search({
        lat: -8.05,
        lng: -34.88,
      } as BuscarEstabelecimentosDto);

      expect(resultado.dados).toHaveLength(1);
    });

    it('NÃO cai no fallback quando o ES responde 400 (bug de query): relança o erro', async () => {
      buscarEstabelecimentos.mockRejectedValue(
        new errors.ResponseError({
          statusCode: 400,
          body: { error: { type: 'parsing_exception' } },
          headers: {},
          meta: {} as never,
          warnings: null,
        }),
      );

      await expect(
        service.search({
          lat: -8.05,
          lng: -34.88,
        } as BuscarEstabelecimentosDto),
      ).rejects.toBeInstanceOf(errors.ResponseError);
      expect(queryRaw).not.toHaveBeenCalled();
    });

    it('falha do PostgreSQL depois do ES responder NÃO dispara o fallback (erro de banco é relançado)', async () => {
      buscarEstabelecimentos.mockResolvedValue({
        itens: [
          { estabelecimento: { id: 'estabelecimento-1' }, distanciaKm: 1 },
        ],
        total: 1,
        pagina: 1,
        totalPaginas: 1,
      });
      findMany.mockRejectedValue(
        Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:5432'), {
          code: 'ECONNREFUSED',
        }),
      );

      await expect(
        service.search({
          lat: -8.05,
          lng: -34.88,
        } as BuscarEstabelecimentosDto),
      ).rejects.toThrow('ECONNREFUSED');
      expect(queryRaw).not.toHaveBeenCalled();
    });

    it('NÃO cai no fallback quando o erro é nosso (TypeError): relança', async () => {
      buscarEstabelecimentos.mockRejectedValue(new TypeError('bug nosso'));

      await expect(
        service.search({
          lat: -8.05,
          lng: -34.88,
        } as BuscarEstabelecimentosDto),
      ).rejects.toBeInstanceOf(TypeError);
      expect(queryRaw).not.toHaveBeenCalled();
    });

    it('combina múltiplos filtros (termo, tipo, especialidade, cidade, estado e raio) na busca geográfica (BE-11)', async () => {
      buscarEstabelecimentos.mockResolvedValue({
        itens: [
          {
            estabelecimento: { id: 'estabelecimento-1' },
            distanciaKm: 2.1,
          },
        ],
        total: 1,
        pagina: 1,
        totalPaginas: 1,
      });

      findMany.mockResolvedValue([estabelecimento]);

      const resultado = await service.search({
        termo: 'São João',
        tipo: 'HOSPITAL',
        especialidade: 'Cardiologia',
        cidade: 'Recife',
        estado: 'PE',
        lat: -8.0476,
        lng: -34.877,
        raioKm: 15,
      } as BuscarEstabelecimentosDto);

      expect(buscarEstabelecimentos).toHaveBeenCalledWith({
        termo: 'São João',
        tipo: 'HOSPITAL',
        especialidade: 'Cardiologia',
        cidade: 'Recife',
        estado: 'PE',
        localizacao: {
          lat: -8.0476,
          lon: -34.877,
          raioKm: 15,
        },
        pagina: 1,
        limite: 20,
      });

      expect(resultado.dados).toHaveLength(1);
      expect(resultado.dados[0].id).toBe('estabelecimento-1');
      expect((resultado.dados[0] as { distanciaKm?: number }).distanciaKm).toBe(
        2.1,
      );
    });

    it('tipo inexistente na busca geográfica devolve lista vazia, sem erro (RN05, BE-11)', async () => {
      buscarEstabelecimentos.mockResolvedValue({
        itens: [],
        total: 0,
        pagina: 1,
        totalPaginas: 0,
      });

      const resultado = await service.search({
        tipo: 'LABORATORIO',
        lat: -8.05,
        lng: -34.88,
        raioKm: 10,
      } as BuscarEstabelecimentosDto);

      expect(resultado.dados).toEqual([]);
      expect(resultado.paginacao.total).toBe(0);
      expect(findMany).not.toHaveBeenCalled();
    });

    it('especialidade inexistente na busca geográfica devolve lista vazia, sem erro (RN06, BE-11)', async () => {
      buscarEstabelecimentos.mockResolvedValue({
        itens: [],
        total: 0,
        pagina: 1,
        totalPaginas: 0,
      });

      const resultado = await service.search({
        especialidade: 'Especialidade Inexistente',
        lat: -8.05,
        lng: -34.88,
        raioKm: 10,
      } as BuscarEstabelecimentosDto);

      expect(resultado.dados).toEqual([]);
      expect(resultado.paginacao.total).toBe(0);
      expect(findMany).not.toHaveBeenCalled();
    });

    it('paginação para scroll infinito informa temMais e mantém ordem estável (BE-13)', async () => {
      // Página 1 de 2
      buscarEstabelecimentos.mockResolvedValueOnce({
        itens: [
          {
            estabelecimento: { id: 'estabelecimento-1' },
            distanciaKm: 1.2,
          },
        ],
        total: 2,
        pagina: 1,
        totalPaginas: 2,
      });

      findMany.mockResolvedValueOnce([estabelecimento]);

      const pagina1 = await service.search({
        lat: -8.05389,
        lng: -34.88111,
        limite: 1,
        pagina: 1,
      });

      expect(pagina1.dados).toHaveLength(1);
      expect(pagina1.dados[0].id).toBe('estabelecimento-1');
      expect(pagina1.paginacao.temMais).toBe(true);
      expect(pagina1.paginacao.pagina).toBe(1);
      expect(pagina1.paginacao.totalPaginas).toBe(2);

      // Página 2 de 2 (última página)
      buscarEstabelecimentos.mockResolvedValueOnce({
        itens: [
          {
            estabelecimento: { id: 'estabelecimento-2' },
            distanciaKm: 3.5,
          },
        ],
        total: 2,
        pagina: 2,
        totalPaginas: 2,
      });

      findMany.mockResolvedValueOnce([
        { ...estabelecimento, id: 'estabelecimento-2', nome: 'Clínica 2' },
      ]);

      const pagina2 = await service.search({
        lat: -8.05389,
        lng: -34.88111,
        limite: 1,
        pagina: 2,
      });

      expect(pagina2.dados).toHaveLength(1);
      expect(pagina2.dados[0].id).toBe('estabelecimento-2');
      expect(pagina2.paginacao.temMais).toBe(false);
      expect(pagina2.paginacao.pagina).toBe(2);

      // O mock devolve cada página sem olhar os argumentos: sem isto, fixar pagina/limite
      // na chamada ao ES (ex.: 1 e 20) passaria com a suíte verde (QA-06 #57).
      expect(buscarEstabelecimentos).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({ pagina: 1, limite: 1 }),
      );
      expect(buscarEstabelecimentos).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({ pagina: 2, limite: 1 }),
      );
    });

    it('sem coordenadas, a busca funciona pelo banco sem campo distanciaKm (BE-14)', async () => {
      count.mockResolvedValueOnce(1);
      findMany.mockResolvedValueOnce([estabelecimento]);

      const resultado = await service.search({
        termo: 'São João',
      } as BuscarEstabelecimentosDto);

      expect(buscarEstabelecimentos).not.toHaveBeenCalled();
      expect(resultado.dados).toHaveLength(1);
      expect(resultado.dados[0]).not.toHaveProperty('distanciaKm');
      expect(resultado.paginacao.total).toBe(1);
      expect(resultado.paginacao.temMais).toBe(false);
    });
  });
});
