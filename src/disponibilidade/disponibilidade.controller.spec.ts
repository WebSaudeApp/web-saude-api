import { ServiceUnavailableException } from '@nestjs/common';
import { DisponibilidadeController } from './disponibilidade.controller';
import { PrismaService } from '../database/prisma.service';
import { BuscaService } from '../busca/busca.service';

describe('DisponibilidadeController', () => {
  it('retorna ok quando o banco e o elasticsearch estão conectados', async () => {
    const prisma = {
      isDatabaseConnected: jest.fn().mockResolvedValue(true),
    };
    const busca = {
      estaDisponivel: jest.fn().mockResolvedValue(true),
      situacaoIndice: jest.fn().mockResolvedValue('disponivel'),
    };
    const controller = new DisponibilidadeController(
      prisma as unknown as PrismaService,
      busca as unknown as BuscaService,
    );

    await expect(controller.verificar()).resolves.toEqual({
      status: 'ok',
      banco: 'conectado',
      elasticsearch: 'conectado',
      indiceBusca: 'disponivel',
    });
  });

  it('lança 503 quando o banco está desconectado', async () => {
    const prisma = {
      isDatabaseConnected: jest.fn().mockResolvedValue(false),
    };
    const busca = {
      estaDisponivel: jest.fn().mockResolvedValue(true),
      situacaoIndice: jest.fn().mockResolvedValue('disponivel'),
    };
    const controller = new DisponibilidadeController(
      prisma as unknown as PrismaService,
      busca as unknown as BuscaService,
    );

    const promessa = controller.verificar();
    await expect(promessa).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(promessa).rejects.toMatchObject({
      response: {
        status: 'erro',
        banco: 'desconectado',
        elasticsearch: 'conectado',
      },
    });
  });

  it('responde 200 degradado quando só o elasticsearch está indisponível', async () => {
    const prisma = {
      isDatabaseConnected: jest.fn().mockResolvedValue(true),
    };
    const busca = {
      estaDisponivel: jest.fn().mockResolvedValue(false),
      situacaoIndice: jest.fn().mockResolvedValue('ausente'),
    };
    const controller = new DisponibilidadeController(
      prisma as unknown as PrismaService,
      busca as unknown as BuscaService,
    );

    await expect(controller.verificar()).resolves.toEqual({
      status: 'degradado',
      banco: 'conectado',
      elasticsearch: 'desconectado',
      indiceBusca: 'desconhecido',
    });
  });

  it('responde 200 degradado quando o ES está no ar mas o alias de busca não existe (ES subiu depois da API)', async () => {
    const prisma = {
      isDatabaseConnected: jest.fn().mockResolvedValue(true),
    };
    const busca = {
      estaDisponivel: jest.fn().mockResolvedValue(true),
      situacaoIndice: jest.fn().mockResolvedValue('ausente'),
    };
    const controller = new DisponibilidadeController(
      prisma as unknown as PrismaService,
      busca as unknown as BuscaService,
    );

    await expect(controller.verificar()).resolves.toEqual({
      status: 'degradado',
      banco: 'conectado',
      elasticsearch: 'conectado',
      indiceBusca: 'ausente',
    });
  });

  it('mantém status ok quando a checagem do índice é inconclusiva (403/timeout = desconhecido)', async () => {
    const prisma = {
      isDatabaseConnected: jest.fn().mockResolvedValue(true),
    };
    const busca = {
      estaDisponivel: jest.fn().mockResolvedValue(true),
      situacaoIndice: jest.fn().mockResolvedValue('desconhecido'),
    };
    const controller = new DisponibilidadeController(
      prisma as unknown as PrismaService,
      busca as unknown as BuscaService,
    );

    await expect(controller.verificar()).resolves.toEqual({
      status: 'ok',
      banco: 'conectado',
      elasticsearch: 'conectado',
      indiceBusca: 'desconhecido',
    });
  });

  it('passa o prazo de 1,5 s às duas checagens do ES (não usa o timeout padrão do cliente)', async () => {
    const prisma = {
      isDatabaseConnected: jest.fn().mockResolvedValue(true),
    };
    const busca = {
      estaDisponivel: jest.fn().mockResolvedValue(true),
      situacaoIndice: jest.fn().mockResolvedValue('disponivel'),
    };
    const controller = new DisponibilidadeController(
      prisma as unknown as PrismaService,
      busca as unknown as BuscaService,
    );

    await controller.verificar();

    expect(busca.estaDisponivel).toHaveBeenCalledWith(1500);
    expect(busca.situacaoIndice).toHaveBeenCalledWith(1500);
  });

  it('lança 503 quando o banco e o elasticsearch estão fora ao mesmo tempo', async () => {
    const prisma = {
      isDatabaseConnected: jest.fn().mockResolvedValue(false),
    };
    const busca = {
      estaDisponivel: jest.fn().mockResolvedValue(false),
      situacaoIndice: jest.fn(),
    };
    const controller = new DisponibilidadeController(
      prisma as unknown as PrismaService,
      busca as unknown as BuscaService,
    );

    const promessa = controller.verificar();
    await expect(promessa).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(promessa).rejects.toMatchObject({
      response: {
        status: 'erro',
        banco: 'desconectado',
        elasticsearch: 'desconectado',
        indiceBusca: 'desconhecido',
      },
    });
    expect(busca.situacaoIndice).not.toHaveBeenCalled();
  });

  it('retorna mensagem api online na rota raiz', () => {
    const prisma = {} as PrismaService;
    const busca = {} as BuscaService;
    const controller = new DisponibilidadeController(prisma, busca);

    expect(controller.raiz()).toEqual({ mensagem: 'api online' });
  });
});
