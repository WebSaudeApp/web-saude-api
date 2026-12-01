import { existsSync, readFileSync } from 'fs';
import { resolve } from 'path';
import {
  hostLocalAutorizado,
  validarAmbienteSeguroTestes,
} from '../src/common/config/guard-test-env';

/**
 * QA-07 (#58): monta o ambiente dos testes e aplica a guarda.
 *
 * Ordem de precedência: shell (inclui o `env` do CI) > `.env.test` > `.env` > padrão local.
 * Uma URL remota vinda do `.env` comum é descartada e cai no padrão local, para não travar
 * quem acabou de clonar o projeto com o `.env` do dia a dia. Uma URL remota vinda do shell
 * ou do `.env.test` foi escolhida de propósito e aborta a execução na guarda.
 */

export const CHAVES_PROTEGIDAS = [
  'DATABASE_URL',
  'DIRECT_URL',
  'ELASTICSEARCH_NODE',
] as const;
type ChaveProtegida = (typeof CHAVES_PROTEGIDAS)[number];

export const PADROES_DE_TESTE: Record<string, string> = {
  NODE_ENV: 'test',
  PORT: '3000',
  DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/websaude',
  DIRECT_URL: 'postgresql://postgres:postgres@localhost:5432/websaude',
  CORS_ORIGINS: 'http://localhost:5173',
  THROTTLE_TTL_MS: '60000',
  THROTTLE_LIMIT: '100',
  SWAGGER_ENABLED: 'false',
  ELASTICSEARCH_NODE: 'http://localhost:9200',
};

export type Origem = 'shell' | '.env.test' | '.env' | 'padrão';

export interface Descartado {
  chave: ChaveProtegida;
  destino: string;
}

export interface AmbienteDeTeste {
  origem: Record<ChaveProtegida, Origem>;
  descartados: Descartado[];
}

export function lerLinhasEnv(conteudo: string): [string, string][] {
  const pares: [string, string][] = [];
  for (const line of conteudo.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }
    const separator = trimmed.indexOf('=');
    if (separator === -1) {
      continue;
    }
    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    pares.push([key, value]);
  }
  return pares;
}

/** Host, porta e banco de uma URL, sem usuário nem senha, para aparecer no log. */
export function descreverDestino(url: string | undefined): string {
  if (!url) {
    return '(vazio)';
  }
  try {
    const u = new URL(url);
    const porta = u.port ? `:${u.port}` : '';
    const caminho = u.pathname && u.pathname !== '/' ? u.pathname : '';
    return `${u.hostname}${porta}${caminho}`;
  } catch {
    return '(URL ilegível)';
  }
}

export function carregarAmbienteDeTeste(
  raiz: string = resolve(__dirname, '..'),
  env: NodeJS.ProcessEnv = process.env,
): AmbienteDeTeste {
  const caminhoEnvTest = resolve(raiz, '.env.test');
  const caminhoEnv = resolve(raiz, '.env');
  const arquivo: '.env.test' | '.env' | null = existsSync(caminhoEnvTest)
    ? '.env.test'
    : existsSync(caminhoEnv)
      ? '.env'
      : null;
  const pares =
    arquivo === null
      ? []
      : lerLinhasEnv(
          readFileSync(
            arquivo === '.env.test' ? caminhoEnvTest : caminhoEnv,
            'utf8',
          ),
        );

  const origem = {} as Record<ChaveProtegida, Origem>;
  for (const chave of CHAVES_PROTEGIDAS) {
    if (env[chave]) {
      origem[chave] = 'shell';
    }
  }

  // A flag é lida uma vez, antes de aplicar o arquivo: o shell manda; sem ele, vale o arquivo.
  const flagDoArquivo = pares.find(
    ([chave]) => chave === 'ALLOW_REMOTE_TEST_DATABASE',
  )?.[1];
  const permiteRemoto =
    (env.ALLOW_REMOTE_TEST_DATABASE || flagDoArquivo) === 'true';

  const descartados: Descartado[] = [];
  for (const [chave, valor] of pares) {
    if (env[chave]) {
      continue;
    }
    const protegida = (CHAVES_PROTEGIDAS as readonly string[]).includes(chave);
    if (
      protegida &&
      arquivo === '.env' &&
      !permiteRemoto &&
      !hostLocalAutorizado(valor)
    ) {
      // Valor vazio não é remoto: só cai no padrão, sem aviso.
      if (valor) {
        descartados.push({
          chave: chave as ChaveProtegida,
          destino: descreverDestino(valor),
        });
      }
      continue;
    }
    env[chave] = valor;
    if (protegida && arquivo) {
      origem[chave as ChaveProtegida] = arquivo;
    }
  }

  for (const [chave, valor] of Object.entries(PADROES_DE_TESTE)) {
    if (!env[chave]) {
      env[chave] = valor;
      if ((CHAVES_PROTEGIDAS as readonly string[]).includes(chave)) {
        origem[chave as ChaveProtegida] = 'padrão';
      }
    }
  }

  validarAmbienteSeguroTestes(
    {
      DATABASE_URL: env.DATABASE_URL,
      DIRECT_URL: env.DIRECT_URL,
      ELASTICSEARCH_NODE: env.ELASTICSEARCH_NODE,
    },
    permiteRemoto,
  );

  return { origem, descartados };
}

/** A linha única por execução: o banco e o Elasticsearch em uso, de onde vieram, e o que foi ignorado. */
export function resumirAmbiente(
  ambiente: AmbienteDeTeste,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const partes = [
    `[QA-07] Testes usando o banco ${descreverDestino(env.DATABASE_URL)} (origem: ${ambiente.origem.DATABASE_URL})` +
      ` e o Elasticsearch ${descreverDestino(env.ELASTICSEARCH_NODE)} (origem: ${ambiente.origem.ELASTICSEARCH_NODE}).`,
  ];
  if (ambiente.descartados.length > 0) {
    partes.push(
      `Ignorado do .env por ser remoto: ${ambiente.descartados
        .map((d) => `${d.chave} (${d.destino})`)
        .join(', ')}.`,
    );
  }
  return partes.join(' ');
}
