import {
  ALIAS_ESTABELECIMENTOS,
  INDICE_ESTABELECIMENTOS_PADRAO,
} from '../src/busca/constantes';
import { PREFIXO_INDICE_E2E } from './indice-e2e';

/**
 * QA-07 (#58), item 1: os e2e escrevem num índice só desta execução, nunca no
 * `estabelecimentos` de quem roda. O globalSetup define os nomes, a aplicação cria o
 * índice no boot e o globalTeardown apaga.
 */
describe('Índice do Elasticsearch por execução (QA-07 #58)', () => {
  it('a aplicação usa o alias e o índice desta execução', () => {
    expect(ALIAS_ESTABELECIMENTOS).toBe(
      process.env.ELASTICSEARCH_ALIAS_ESTABELECIMENTOS,
    );
    expect(ALIAS_ESTABELECIMENTOS.startsWith(PREFIXO_INDICE_E2E)).toBe(true);
    expect(INDICE_ESTABELECIMENTOS_PADRAO).toBe(`${ALIAS_ESTABELECIMENTOS}_v1`);
  });
});
