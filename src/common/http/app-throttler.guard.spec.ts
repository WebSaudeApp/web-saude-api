import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { ThrottlerModuleOptions, ThrottlerStorage } from '@nestjs/throttler';
import { AppThrottlerGuard } from './app-throttler.guard';

describe('AppThrottlerGuard (Rate limit por visitante atrás de proxy - BE-34 #59)', () => {
  let guard: AppThrottlerGuard;
  let configService: ConfigService;

  const mockOptions: ThrottlerModuleOptions = {
    throttlers: [{ ttl: 60000, limit: 100 }],
  };
  const mockStorageService = {
    increment: jest.fn(),
  } as unknown as ThrottlerStorage;
  const mockReflector = new Reflector();

  function createGuard(configs: Record<string, string | number | undefined>) {
    configService = {
      get: jest.fn(
        (key: string, defaultValue?: unknown) => configs[key] ?? defaultValue,
      ),
    } as unknown as ConfigService;

    return new AppThrottlerGuard(
      mockOptions,
      mockStorageService,
      mockReflector,
      configService,
    );
  }

  it('usa o IP real do visitante quando a requisição vem do proxy com segredo correto', async () => {
    guard = createGuard({ FRONTEND_PROXY_SECRET: 'segredo-super-seguro' });

    const req = {
      ip: '10.0.0.1',
      headers: {
        'x-frontend-proxy-secret': 'segredo-super-seguro',
        'x-frontend-visitor-ip': '203.0.113.195',
      },
    };

    const tracker = await (
      guard as unknown as { getTracker: (r: unknown) => Promise<string> }
    ).getTracker(req);
    expect(tracker).toBe('proxy:203.0.113.195');
  });

  it('recusa lista no cabeçalho do visitante e usa o IP da conexão', async () => {
    guard = createGuard({ FRONTEND_PROXY_SECRET: 'segredo-super-seguro' });

    const req = {
      ip: '10.0.0.1',
      headers: {
        'x-frontend-proxy-secret': 'segredo-super-seguro',
        // Se o front acrescentasse em vez de sobrescrever, o primeiro IP seria o do visitante.
        'x-frontend-visitor-ip': '198.51.100.66, 203.0.113.7',
      },
    };

    const tracker = await (
      guard as unknown as { getTracker: (r: unknown) => Promise<string> }
    ).getTracker(req);
    expect(tracker).toBe('direct:10.0.0.1');
  });

  it('ignora x-forwarded-for (cadeia forjável) e IP inválido no cabeçalho do visitante', async () => {
    guard = createGuard({ FRONTEND_PROXY_SECRET: 'segredo-super-seguro' });

    const req = {
      ip: '10.0.0.1',
      headers: {
        'x-frontend-proxy-secret': 'segredo-super-seguro',
        'x-frontend-visitor-ip': 'nao-e-ip',
        'x-forwarded-for': '1.2.3.4, 203.0.113.195',
      },
    };

    const tracker = await (
      guard as unknown as { getTracker: (r: unknown) => Promise<string> }
    ).getTracker(req);
    expect(tracker).toBe('direct:10.0.0.1');
  });

  it('ignora x-frontend-visitor-ip enviado sem o segredo e usa o IP da conexão', async () => {
    guard = createGuard({ FRONTEND_PROXY_SECRET: 'segredo-super-seguro' });

    const req = {
      ip: '198.51.100.22',
      headers: {
        'x-frontend-visitor-ip': '203.0.113.99',
      },
    };

    const tracker = await (
      guard as unknown as { getTracker: (r: unknown) => Promise<string> }
    ).getTracker(req);
    expect(tracker).toBe('direct:198.51.100.22');
  });

  it('ignora x-frontend-visitor-ip quando o segredo enviado é incorreto', async () => {
    guard = createGuard({ FRONTEND_PROXY_SECRET: 'segredo-super-seguro' });

    const req = {
      ip: '198.51.100.22',
      headers: {
        // Mesmo tamanho do certo: o teste chega à comparação do conteúdo (timingSafeEqual).
        'x-frontend-proxy-secret': 'segredo-super-segurX',
        'x-frontend-visitor-ip': '203.0.113.99',
      },
    };

    const tracker = await (
      guard as unknown as { getTracker: (r: unknown) => Promise<string> }
    ).getTracker(req);
    expect(tracker).toBe('direct:198.51.100.22');
  });

  it('ignora o cabeçalho do visitante quando o segredo não está configurado', async () => {
    guard = createGuard({});

    const req = {
      ip: '198.51.100.22',
      headers: {
        'x-frontend-proxy-secret': 'qualquer-segredo',
        'x-frontend-visitor-ip': '203.0.113.99',
      },
    };

    const tracker = await (
      guard as unknown as { getTracker: (r: unknown) => Promise<string> }
    ).getTracker(req);
    expect(tracker).toBe('direct:198.51.100.22');
  });
});
