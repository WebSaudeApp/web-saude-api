/**
 * QA-07 (#58): cada execução dos e2e usa um índice e um alias só dela, criados pela
 * própria aplicação no boot (`BuscaService.onModuleInit`) e apagados no fim, mesmo se
 * um teste falhar no meio. Nada é escrito no índice `estabelecimentos` de quem roda.
 */

export const PREFIXO_INDICE_E2E = 'estabelecimentos_e2e_';

export function nomesDoIndiceDaExecucao(execucao: string): {
  alias: string;
  indice: string;
} {
  const alias = `${PREFIXO_INDICE_E2E}${execucao}`;
  return { alias, indice: `${alias}_v1` };
}

/** Cabeçalho de autenticação igual ao do `BuscaModule`, para um ES local com segurança ligada. */
export function cabecalhosElasticsearch(
  env: NodeJS.ProcessEnv = process.env,
): Record<string, string> {
  if (env.ELASTICSEARCH_API_KEY) {
    return { Authorization: `ApiKey ${env.ELASTICSEARCH_API_KEY}` };
  }
  if (env.ELASTICSEARCH_USERNAME && env.ELASTICSEARCH_PASSWORD) {
    const basico = Buffer.from(
      `${env.ELASTICSEARCH_USERNAME}:${env.ELASTICSEARCH_PASSWORD}`,
    ).toString('base64');
    return { Authorization: `Basic ${basico}` };
  }
  return {};
}

export function urlElasticsearch(
  caminho: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  return `${(env.ELASTICSEARCH_NODE ?? '').replace(/\/+$/, '')}/${caminho}`;
}
