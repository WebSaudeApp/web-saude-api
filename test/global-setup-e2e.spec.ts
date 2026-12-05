import globalSetupE2e from './global-setup-e2e';
import { exigirNodeEnvDeTeste } from './indice-e2e';

/**
 * QA-07 (#58): o índice por execução só vale com NODE_ENV=test. Um NODE_ENV=development
 * exportado no terminal faria os e2e escreverem no `estabelecimentos` de quem roda.
 */
describe('QA-07: globalSetup dos e2e exige NODE_ENV=test', () => {
  const nodeEnvOriginal = process.env.NODE_ENV;
  const aliasOriginal = process.env.ELASTICSEARCH_ALIAS_ESTABELECIMENTOS;
  const indiceOriginal = process.env.ELASTICSEARCH_INDEX_ESTABELECIMENTOS;

  afterEach(() => {
    process.env.NODE_ENV = nodeEnvOriginal;
    for (const [chave, valor] of [
      ['ELASTICSEARCH_ALIAS_ESTABELECIMENTOS', aliasOriginal],
      ['ELASTICSEARCH_INDEX_ESTABELECIMENTOS', indiceOriginal],
    ] as const) {
      if (valor === undefined) {
        delete process.env[chave];
      } else {
        process.env[chave] = valor;
      }
    }
  });

  it('aborta antes de definir o índice quando NODE_ENV=development', async () => {
    process.env.NODE_ENV = 'development';

    await expect(globalSetupE2e()).rejects.toThrow(
      "[QA-07] Os e2e exigem NODE_ENV=test, mas está 'development'",
    );
    expect(process.env.ELASTICSEARCH_INDEX_ESTABELECIMENTOS).toBe(
      indiceOriginal,
    );
  });

  it('aceita NODE_ENV=test (controle: o aborto acima vem da checagem)', () => {
    expect(() => exigirNodeEnvDeTeste({ NODE_ENV: 'test' })).not.toThrow();
  });

  it('aborta quando NODE_ENV não está definido', () => {
    expect(() => exigirNodeEnvDeTeste({})).toThrow("mas está '(vazio)'");
  });
});
