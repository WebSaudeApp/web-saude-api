import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import {
  carregarAmbienteDeTeste,
  descreverDestino,
  PADROES_DE_TESTE,
  resumirAmbiente,
} from './ambiente-de-teste';

const DB_REMOTO =
  'postgresql://postgres.ref:senha@aws-0-us-west-2.pooler.supabase.com:6543/postgres';
const DIRECT_REMOTO =
  'postgresql://postgres.ref:senha@aws-0-us-west-2.pooler.supabase.com:5432/postgres';
const ES_REMOTO = 'https://meu-cluster.es.io:9243';

describe('QA-07: carregarAmbienteDeTeste', () => {
  let raiz: string;

  beforeEach(() => {
    raiz = mkdtempSync(join(tmpdir(), 'qa07-'));
  });

  afterEach(() => {
    rmSync(raiz, { recursive: true, force: true });
  });

  const escrever = (arquivo: string, linhas: string[]) =>
    writeFileSync(join(raiz, arquivo), linhas.join('\n'));

  it('sem arquivo e sem shell, usa os padrões locais', () => {
    const env: NodeJS.ProcessEnv = {};
    const ambiente = carregarAmbienteDeTeste(raiz, env);

    expect(env.DATABASE_URL).toBe(PADROES_DE_TESTE.DATABASE_URL);
    expect(env.ELASTICSEARCH_NODE).toBe(PADROES_DE_TESTE.ELASTICSEARCH_NODE);
    expect(ambiente.origem).toEqual({
      DATABASE_URL: 'padrão',
      DIRECT_URL: 'padrão',
      ELASTICSEARCH_NODE: 'padrão',
    });
    expect(ambiente.descartados).toEqual([]);
  });

  it('descarta as URLs remotas do .env comum, cai no padrão local e diz o que ignorou', () => {
    escrever('.env', [
      `DATABASE_URL="${DB_REMOTO}"`,
      `DIRECT_URL="${DIRECT_REMOTO}"`,
      `ELASTICSEARCH_NODE=${ES_REMOTO}`,
      'JWT_SECRET=segredo-do-env',
    ]);
    const env: NodeJS.ProcessEnv = {};
    const ambiente = carregarAmbienteDeTeste(raiz, env);

    expect(env.DATABASE_URL).toBe(PADROES_DE_TESTE.DATABASE_URL);
    expect(env.DIRECT_URL).toBe(PADROES_DE_TESTE.DIRECT_URL);
    expect(env.ELASTICSEARCH_NODE).toBe(PADROES_DE_TESTE.ELASTICSEARCH_NODE);
    // O resto do .env continua valendo.
    expect(env.JWT_SECRET).toBe('segredo-do-env');
    expect(ambiente.descartados).toEqual([
      {
        chave: 'DATABASE_URL',
        destino: 'aws-0-us-west-2.pooler.supabase.com:6543/postgres',
      },
      {
        chave: 'DIRECT_URL',
        destino: 'aws-0-us-west-2.pooler.supabase.com:5432/postgres',
      },
      { chave: 'ELASTICSEARCH_NODE', destino: 'meu-cluster.es.io:9243' },
    ]);
    expect(ambiente.origem.DATABASE_URL).toBe('padrão');
  });

  it('a linha de resumo diz o banco em uso, a origem e o que foi ignorado, sem senha', () => {
    escrever('.env', [`DATABASE_URL="${DB_REMOTO}"`]);
    const env: NodeJS.ProcessEnv = {};
    const linha = resumirAmbiente(carregarAmbienteDeTeste(raiz, env), env);

    expect(linha).toBe(
      '[QA-07] Testes usando o banco localhost:5432/websaude (origem: padrão)' +
        ' e o Elasticsearch localhost:9200 (origem: padrão).' +
        ' Ignorado do .env por ser remoto: DATABASE_URL (aws-0-us-west-2.pooler.supabase.com:6543/postgres).',
    );
    expect(linha).not.toContain('senha');
  });

  it('valor vazio no .env cai no padrão sem ser chamado de remoto', () => {
    escrever('.env', ['DATABASE_URL=', 'ELASTICSEARCH_NODE=""']);
    const env: NodeJS.ProcessEnv = {};
    const ambiente = carregarAmbienteDeTeste(raiz, env);

    expect(env.DATABASE_URL).toBe(PADROES_DE_TESTE.DATABASE_URL);
    expect(ambiente.descartados).toEqual([]);
  });

  it('URL local do .env é usada e a origem é .env', () => {
    escrever('.env', ['DATABASE_URL=postgresql://u:p@localhost:5433/outro']);
    const env: NodeJS.ProcessEnv = {};
    const ambiente = carregarAmbienteDeTeste(raiz, env);

    expect(env.DATABASE_URL).toBe('postgresql://u:p@localhost:5433/outro');
    expect(ambiente.origem.DATABASE_URL).toBe('.env');
  });

  it('o shell tem precedência sobre o arquivo, e a origem é shell', () => {
    escrever('.env', ['DATABASE_URL=postgresql://u:p@localhost:5433/outro']);
    const env: NodeJS.ProcessEnv = {
      DATABASE_URL: 'postgresql://u:p@127.0.0.1:5432/do-shell',
    };
    const ambiente = carregarAmbienteDeTeste(raiz, env);

    expect(env.DATABASE_URL).toBe('postgresql://u:p@127.0.0.1:5432/do-shell');
    expect(ambiente.origem.DATABASE_URL).toBe('shell');
  });

  it.each([
    ['DATABASE_URL', DB_REMOTO],
    ['DIRECT_URL', DIRECT_REMOTO],
    ['ELASTICSEARCH_NODE', ES_REMOTO],
  ])('%s remota exportada no shell aborta (não é descartada)', (chave, url) => {
    expect(() => carregarAmbienteDeTeste(raiz, { [chave]: url })).toThrow(
      `${chave} aponta para um host remoto`,
    );
  });

  it('URL remota no .env.test aborta: o arquivo de teste foi escrito de propósito', () => {
    escrever('.env.test', [`DATABASE_URL=${DB_REMOTO}`]);
    escrever('.env', ['DATABASE_URL=postgresql://u:p@localhost:5432/websaude']);

    expect(() => carregarAmbienteDeTeste(raiz, {})).toThrow(
      /DATABASE_URL aponta para um host remoto/,
    );
  });

  it('a flag no .env vale qualquer que seja a posição da linha', () => {
    for (const linhas of [
      ['ALLOW_REMOTE_TEST_DATABASE=true', `DATABASE_URL=${DB_REMOTO}`],
      [`DATABASE_URL=${DB_REMOTO}`, 'ALLOW_REMOTE_TEST_DATABASE=true'],
    ]) {
      escrever('.env', linhas);
      const env: NodeJS.ProcessEnv = {};
      carregarAmbienteDeTeste(raiz, env);
      expect(env.DATABASE_URL).toBe(DB_REMOTO);
    }
  });

  it('a flag do shell vence a do arquivo', () => {
    escrever('.env', [
      'ALLOW_REMOTE_TEST_DATABASE=true',
      `DATABASE_URL=${DB_REMOTO}`,
    ]);
    const env: NodeJS.ProcessEnv = { ALLOW_REMOTE_TEST_DATABASE: 'false' };
    const ambiente = carregarAmbienteDeTeste(raiz, env);

    expect(env.DATABASE_URL).toBe(PADROES_DE_TESTE.DATABASE_URL);
    expect(ambiente.descartados.map((d) => d.chave)).toEqual(['DATABASE_URL']);
  });
});

describe('QA-07: descreverDestino', () => {
  it('mostra host, porta e banco, nunca usuário nem senha', () => {
    expect(descreverDestino(DB_REMOTO)).toBe(
      'aws-0-us-west-2.pooler.supabase.com:6543/postgres',
    );
    expect(descreverDestino('http://localhost:9200')).toBe('localhost:9200');
    expect(descreverDestino('nao-e-url')).toBe('(URL ilegível)');
    expect(descreverDestino(undefined)).toBe('(vazio)');
  });
});
