import { spawnSync } from 'child_process';
import { resolve } from 'path';

/**
 * QA-07 (#58), critério 1: a proteção é a chamada no setup, não só a função.
 * Carrega o `test/setup-env.ts` de verdade, num processo novo, como o Jest faz antes de
 * cada arquivo de teste. Se alguém apagar a chamada da guarda, o caso remoto passa a sair
 * com código 0 e este teste fica vermelho.
 */
const SETUP_ENV = resolve(__dirname, 'setup-env.ts');

function carregarSetupEnv(env: Record<string, string>) {
  return spawnSync(process.execPath, ['-r', 'ts-node/register', SETUP_ENV], {
    cwd: resolve(__dirname, '..'),
    encoding: 'utf8',
    timeout: 60000,
    env: {
      PATH: process.env.PATH ?? '',
      SystemRoot: process.env.SystemRoot ?? '',
      TS_NODE_TRANSPILE_ONLY: 'true',
      // O shell vence o .env de quem roda: o resultado não depende da máquina.
      ALLOW_REMOTE_TEST_DATABASE: 'false',
      DIRECT_URL: 'postgresql://postgres:postgres@localhost:5432/websaude',
      ELASTICSEARCH_NODE: 'http://localhost:9200',
      ...env,
    },
  });
}

describe('QA-07: test/setup-env.ts', () => {
  jest.setTimeout(60000);

  it('aborta o carregamento quando a DATABASE_URL exportada é remota', () => {
    const resultado = carregarSetupEnv({
      DATABASE_URL:
        'postgresql://postgres.ref:senha@aws-0-us-west-2.pooler.supabase.com:6543/postgres',
    });

    expect(resultado.status).not.toBe(0);
    expect(resultado.stderr).toContain(
      "[SEGURANÇA QA-07] Execução de testes abortada: DATABASE_URL aponta para um host remoto/não reconhecido ('aws-0-us-west-2.pooler.supabase.com')",
    );
  });

  it('carrega sem erro quando tudo é local (controle: o aborto acima vem da guarda)', () => {
    const resultado = carregarSetupEnv({
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/websaude',
    });

    expect(resultado.stderr).toBe('');
    expect(resultado.status).toBe(0);
  });
});
