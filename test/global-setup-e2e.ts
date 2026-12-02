import { randomBytes } from 'crypto';
import { carregarAmbienteDeTeste, resumirAmbiente } from './ambiente-de-teste';
import {
  cabecalhosElasticsearch,
  exigirNodeEnvDeTeste,
  nomesDoIndiceDaExecucao,
  urlElasticsearch,
} from './indice-e2e';

// QA-07 (#58): uma vez por execução de `npm run test:e2e`, antes de qualquer arquivo.
// Os workers do Jest herdam o process.env daqui, então todos usam o mesmo índice.
export default async function globalSetupE2e(): Promise<void> {
  const ambiente = carregarAmbienteDeTeste();
  exigirNodeEnvDeTeste();

  const execucao = `${Date.now().toString(36)}${randomBytes(3).toString('hex')}`;
  const { alias, indice } = nomesDoIndiceDaExecucao(execucao);
  process.env.ELASTICSEARCH_ALIAS_ESTABELECIMENTOS = alias;
  process.env.ELASTICSEARCH_INDEX_ESTABELECIMENTOS = indice;

  try {
    const resposta = await fetch(urlElasticsearch('', process.env), {
      headers: cabecalhosElasticsearch(),
      signal: AbortSignal.timeout(5000),
    });
    if (!resposta.ok) {
      throw new Error(`status ${resposta.status}`);
    }
  } catch (erro) {
    throw new Error(
      `Elasticsearch indisponível em ${process.env.ELASTICSEARCH_NODE} (${erro instanceof Error ? erro.message : String(erro)}): os e2e exigem \`docker compose up -d\`.`,
    );
  }

  console.log(
    `\n${resumirAmbiente(ambiente)} Índice desta execução: ${indice}.`,
  );
}
