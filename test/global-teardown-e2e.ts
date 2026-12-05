import { cabecalhosElasticsearch, urlElasticsearch } from './indice-e2e';

// QA-07 (#58): apaga o índice da execução. Roda mesmo quando algum teste falhou.
// Falha alto se não conseguir: índice esquecido é o resíduo que a #58 quer evitar.
export default async function globalTeardownE2e(): Promise<void> {
  const indice = process.env.ELASTICSEARCH_INDEX_ESTABELECIMENTOS;
  if (!indice) {
    return;
  }
  const url = urlElasticsearch(encodeURIComponent(indice));
  const headers = cabecalhosElasticsearch();

  const apagar = await fetch(url, { method: 'DELETE', headers });
  // 404: nenhum teste chegou a subir a aplicação, então o índice nem foi criado.
  if (!apagar.ok && apagar.status !== 404) {
    throw new Error(
      `[QA-07] Não foi possível apagar o índice ${indice}: status ${apagar.status} ${await apagar.text()}`,
    );
  }
  const conferir = await fetch(url, { method: 'HEAD', headers });
  if (conferir.status !== 404) {
    throw new Error(
      `[QA-07] O índice ${indice} continua no Elasticsearch depois do DELETE (status ${conferir.status}).`,
    );
  }
  console.log(`[QA-07] Índice ${indice} apagado.`);
}
