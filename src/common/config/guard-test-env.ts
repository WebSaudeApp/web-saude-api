/**
 * QA-07 (#58): Guarda de segurança para isolamento do ambiente de testes
 *
 * Impede que suítes de teste (especialmente E2E/integração) executem contra
 * bancos de dados remotos ou instâncias de produção (ex.: Supabase, RDS, Elastic cloud),
 * evitando vazamento, destruição de dados reais ou criação de registros órfãos.
 */

export const ALLOWED_TEST_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '::1',
  'postgres',
  'elasticsearch',
]);

const normalizarHost = (host: string): string =>
  host.replace(/^\[|\]$/g, '').toLowerCase();

/**
 * Todos os hosts a que a URL pode levar: o hostname e, se houver, o `host=` da query
 * (estilo libpq/socket). Cada driver dá precedência a um deles, então a guarda exige que
 * TODOS sejam locais. Retorna null se o valor não for uma URL legível: falha fechada, sem
 * tentar adivinhar o host de um texto que o `new URL` rejeita.
 */
export function extrairHosts(urlStr?: string): string[] | null {
  if (!urlStr) {
    return null;
  }
  let parsed: URL;
  try {
    parsed = new URL(urlStr);
  } catch {
    return null;
  }
  const hosts = [parsed.hostname, ...parsed.searchParams.getAll('host')]
    .map(normalizarHost)
    .filter((h) => h.length > 0);
  return hosts.length > 0 ? hosts : null;
}

/**
 * O host que reprova a URL: o primeiro que não está na lista de hosts locais.
 * `undefined` quando todos são locais; `null` quando a URL não é legível.
 */
function hostReprovado(valor: string): string | null | undefined {
  const hosts = extrairHosts(valor);
  if (hosts === null) {
    return null;
  }
  return hosts.find((h) => !ALLOWED_TEST_HOSTS.has(h));
}

export function hostLocalAutorizado(valor?: string): boolean {
  return (
    valor !== undefined && valor !== '' && hostReprovado(valor) === undefined
  );
}

export interface UrlsDosTestes {
  DATABASE_URL?: string;
  DIRECT_URL?: string;
  ELASTICSEARCH_NODE?: string;
}

export function validarAmbienteSeguroTestes(
  urls: UrlsDosTestes,
  allowRemote: boolean,
): void {
  if (allowRemote) {
    return;
  }

  for (const [chave, valor] of Object.entries(urls) as [
    keyof UrlsDosTestes,
    string | undefined,
  ][]) {
    // Valor vazio não aponta para lugar nenhum: o setup preenche o padrão local antes.
    if (!valor) {
      continue;
    }
    const reprovado = hostReprovado(valor);
    if (reprovado === undefined) {
      continue;
    }
    throw new Error(
      `[SEGURANÇA QA-07] Execução de testes abortada: ${chave} aponta para um host remoto/não reconhecido ('${reprovado ?? 'URL ilegível'}'). ` +
        `Nos testes use os serviços locais do docker compose (localhost:5432 e localhost:9200). ` +
        `Para rodar contra este host de propósito, defina ALLOW_REMOTE_TEST_DATABASE=true.`,
    );
  }
}
