import {
  extrairHosts,
  hostLocalAutorizado,
  validarAmbienteSeguroTestes,
} from './guard-test-env';

const DB_LOCAL = 'postgresql://postgres:postgres@localhost:5432/websaude';
const ES_LOCAL = 'http://localhost:9200';
const DB_REMOTO =
  'postgresql://postgres:pass@aws-0-us-west-2.pooler.supabase.com:6543/postgres';

describe('QA-07: Guarda de isolamento do ambiente de testes', () => {
  describe('extrairHosts', () => {
    it('extrai o hostname de URLs http e postgresql', () => {
      expect(extrairHosts(ES_LOCAL)).toEqual(['localhost']);
      expect(extrairHosts('http://127.0.0.1:9200')).toEqual(['127.0.0.1']);
      expect(extrairHosts(DB_LOCAL)).toEqual(['localhost']);
      expect(extrairHosts(DB_REMOTO)).toEqual([
        'aws-0-us-west-2.pooler.supabase.com',
      ]);
    });

    it('inclui o host= da query', () => {
      expect(
        extrairHosts(
          'postgresql://u:p@localhost:5432/db?host=prod.example.com',
        ),
      ).toEqual(['localhost', 'prod.example.com']);
    });

    it('normaliza para minúsculas e tira os colchetes do IPv6', () => {
      expect(extrairHosts('http://LocalHost:9200')).toEqual(['localhost']);
      expect(extrairHosts('postgresql://u:p@POSTGRES:5432/db')).toEqual([
        'postgres',
      ]);
      expect(extrairHosts('http://[::1]:9200')).toEqual(['::1']);
    });

    it('retorna null para vazio e para texto que não é URL, mesmo com @localhost', () => {
      expect(extrairHosts('')).toBeNull();
      expect(extrairHosts(undefined)).toBeNull();
      expect(extrairHosts('valor-ilegivel')).toBeNull();
      expect(extrairHosts('//usuario:senha@localhost:5432/db')).toBeNull();
    });
  });

  describe('hostLocalAutorizado', () => {
    it('aceita só URL legível com todos os hosts locais', () => {
      expect(hostLocalAutorizado(DB_LOCAL)).toBe(true);
      expect(hostLocalAutorizado('http://LOCALHOST:9200')).toBe(true);
      expect(hostLocalAutorizado(DB_REMOTO)).toBe(false);
      expect(hostLocalAutorizado('//usuario:senha@localhost:5432/db')).toBe(
        false,
      );
      expect(hostLocalAutorizado('')).toBe(false);
      expect(hostLocalAutorizado(undefined)).toBe(false);
    });
  });

  describe('validarAmbienteSeguroTestes', () => {
    it('permite hosts locais autorizados (localhost, 127.0.0.1, ::1, postgres, elasticsearch)', () => {
      for (const [db, es] of [
        [DB_LOCAL, ES_LOCAL],
        [
          'postgresql://postgres:postgres@127.0.0.1:5432/websaude',
          'http://127.0.0.1:9200',
        ],
        [
          'postgresql://postgres:postgres@[::1]:5432/websaude',
          'http://[::1]:9200',
        ],
        [
          'postgresql://postgres:postgres@postgres:5432/websaude',
          'http://elasticsearch:9200',
        ],
      ]) {
        expect(() =>
          validarAmbienteSeguroTestes(
            { DATABASE_URL: db, DIRECT_URL: db, ELASTICSEARCH_NODE: es },
            false,
          ),
        ).not.toThrow();
      }
    });

    it('bloqueia DATABASE_URL remota e mostra o host', () => {
      expect(() =>
        validarAmbienteSeguroTestes(
          { DATABASE_URL: DB_REMOTO, ELASTICSEARCH_NODE: ES_LOCAL },
          false,
        ),
      ).toThrow(
        "DATABASE_URL aponta para um host remoto/não reconhecido ('aws-0-us-west-2.pooler.supabase.com')",
      );
    });

    it('bloqueia DIRECT_URL remota', () => {
      expect(() =>
        validarAmbienteSeguroTestes(
          {
            DATABASE_URL: DB_LOCAL,
            DIRECT_URL: 'postgresql://u:p@db.supabase.co:5432/postgres',
          },
          false,
        ),
      ).toThrow(
        "DIRECT_URL aponta para um host remoto/não reconhecido ('db.supabase.co')",
      );
    });

    it('bloqueia ELASTICSEARCH_NODE remoto', () => {
      expect(() =>
        validarAmbienteSeguroTestes(
          {
            DATABASE_URL: DB_LOCAL,
            ELASTICSEARCH_NODE: 'https://my-cloud-es.es.io:9243',
          },
          false,
        ),
      ).toThrow(
        "ELASTICSEARCH_NODE aponta para um host remoto/não reconhecido ('my-cloud-es.es.io')",
      );
    });

    it.each(['DATABASE_URL', 'DIRECT_URL', 'ELASTICSEARCH_NODE'] as const)(
      'falha fechada: %s preenchida e ilegível é bloqueada',
      (chave) => {
        expect(() =>
          validarAmbienteSeguroTestes(
            {
              DATABASE_URL: DB_LOCAL,
              DIRECT_URL: DB_LOCAL,
              ELASTICSEARCH_NODE: ES_LOCAL,
              [chave]: '//usuario:senha@localhost:5432/db',
            },
            false,
          ),
        ).toThrow(
          `${chave} aponta para um host remoto/não reconhecido ('URL ilegível')`,
        );
      },
    );

    it('com host= remoto na query, a mensagem mostra o host da query, não o localhost', () => {
      expect(() =>
        validarAmbienteSeguroTestes(
          {
            DATABASE_URL:
              'postgresql://u:p@localhost:5432/db?host=prod.example.com',
          },
          false,
        ),
      ).toThrow(
        "DATABASE_URL aponta para um host remoto/não reconhecido ('prod.example.com')",
      );
    });

    it('bloqueia hostname remoto mesmo com ?host=localhost (todos os hosts precisam ser locais)', () => {
      expect(() =>
        validarAmbienteSeguroTestes(
          {
            DATABASE_URL:
              'postgresql://u:p@db.prod.example.com:5432/db?host=localhost',
          },
          false,
        ),
      ).toThrow("('db.prod.example.com')");
    });

    it('permite host remoto quando allowRemote for explicitamente true', () => {
      expect(() =>
        validarAmbienteSeguroTestes(
          {
            DATABASE_URL: DB_REMOTO,
            ELASTICSEARCH_NODE: 'https://my-cloud-es.es.io:9243',
          },
          true,
        ),
      ).not.toThrow();
    });
  });
});
