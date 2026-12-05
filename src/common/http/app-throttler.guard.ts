import { timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import {
  InjectThrottlerOptions,
  InjectThrottlerStorage,
  ThrottlerGuard,
  type ThrottlerModuleOptions,
  ThrottlerStorage,
} from '@nestjs/throttler';

/**
 * AppThrottlerGuard (BE-34 #59)
 *
 * Rate limit por visitante atrás do proxy do front.
 *
 * - Com o segredo compartilhado (`x-frontend-proxy-secret` igual a FRONTEND_PROXY_SECRET), a
 *   chave é o IP que o front informa em `x-frontend-visitor-ip`: exatamente um IP, que o front
 *   deve sempre sobrescrever (FRONT-21).
 * - Sem o segredo (ou com segredo errado), a chave é o IP da conexão. O cliente não consegue
 *   forjá-lo, e nenhum cabeçalho dele é lido.
 */
@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  private readonly logger = new Logger(AppThrottlerGuard.name);

  constructor(
    @InjectThrottlerOptions()
    options: ThrottlerModuleOptions,
    @InjectThrottlerStorage()
    storageService: ThrottlerStorage,
    reflector: Reflector,
    private readonly configService: ConfigService,
  ) {
    super(options, storageService, reflector);
  }

  private ultimoAvisoMs = 0;

  /**
   * Aceita exatamente um IP. Uma lista ("a, b") é recusada: se o front acrescentasse em vez de
   * sobrescrever, o primeiro item seria o que o visitante mandou.
   */
  private extrairIpVisitante(valor: string | undefined): string | undefined {
    if (typeof valor !== 'string') {
      return undefined;
    }
    const ip = valor.trim();
    return isIP(ip) !== 0 ? ip : undefined;
  }

  /** Segredo válido sem IP utilizável: o visitante cai no balde direto; avisa 1x por minuto. */
  private avisarIpInvalido(): void {
    const agora = Date.now();
    if (agora - this.ultimoAvisoMs < 60_000) {
      return;
    }
    this.ultimoAvisoMs = agora;
    this.logger.warn(
      'Requisição com X-Frontend-Proxy-Secret válido, mas sem X-Frontend-Visitor-IP utilizável: usando o limite direto. Verifique o proxy do front.',
    );
  }

  protected getTracker(req: Record<string, unknown>): Promise<string> {
    const headers = (req.headers ?? {}) as Record<string, string | undefined>;
    const proxySecret = this.configService.get<string>('FRONTEND_PROXY_SECRET');
    const incomingSecret = headers['x-frontend-proxy-secret'];

    // 1. Requisição do proxy do front com segredo compartilhado: o front informa o IP do
    //    visitante num cabeçalho PRÓPRIO, que ele deve sempre sobrescrever (nunca copiar do cliente).
    //    Não usamos x-forwarded-for aqui: numa cadeia, a primeira entrada pode ter sido escrita
    //    pelo próprio visitante e as últimas são saltos internos.
    if (proxySecret && segredoConfere(incomingSecret, proxySecret)) {
      const clientIp = this.extrairIpVisitante(
        headers['x-frontend-visitor-ip'],
      );
      if (clientIp) {
        return Promise.resolve(`proxy:${clientIp}`);
      }
      this.avisarIpInvalido();
    }

    // 2. Conexão direta ou sem segredo válido: o IP da conexão (req.ip sem `trust proxy`).
    return Promise.resolve(`direct:${req.ip as string}`);
  }
}

function segredoConfere(
  recebido: string | undefined,
  esperado: string,
): boolean {
  if (typeof recebido !== 'string') {
    return false;
  }
  const a = Buffer.from(recebido);
  const b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}
