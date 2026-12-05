# Fluxo de branches (gitflow)

Regras de como o time trabalha com branches neste repositório.

## Sumário

1. [Visão geral](#1-visão-geral)
2. [Branches fixas](#2-branches-fixas)
3. [Branches de trabalho](#3-branches-de-trabalho)
4. [Commits](#4-commits)
5. [Pull requests](#5-pull-requests)
6. [Release (subir para produção)](#6-release-subir-para-produção)
7. [Hotfix (correção urgente)](#7-hotfix-correção-urgente)
8. [Passo a passo do dia a dia](#8-passo-a-passo-do-dia-a-dia)
9. [O que não fazer](#9-o-que-não-fazer)

---

## 1. Visão geral

```
feat/...  ─┐
fix/...   ─┼─► PR ─► main ─► PR de release ─► producao ─► deploy
test/...  ─┘
```

- Todo trabalho começa numa branch que sai da `main`.
- Todo trabalho volta para a `main` por PR.
- A `producao` só recebe o que já está na `main`.

---

## 2. Branches fixas

| Branch | Para que serve | Como recebe código |
|---|---|---|
| `main` | Junta tudo o que foi revisado e passou no CI | Só por PR aprovado |
| `producao` | O que está no ar | Só por PR de release vindo da `main` |

A `producao` fica sempre igual à `main` ou atrás dela, nunca à frente.

---

## 3. Branches de trabalho

### Nome

```
<tipo>/<código-da-tarefa>-<descrição-curta>
```

Tudo em minúsculas, com hífens e sem acento. O código (`be-34`, `qa-07`) é o mesmo da issue.

| Tipo | Quando usar | Exemplo |
|---|---|---|
| `feat/` | funcionalidade nova | `feat/be-18-cadastro-e-login` |
| `fix/` | correção de bug | `fix/be-28-ajustes-fallback` |
| `test/` | só testes | `test/qa-06-testes-que-falham` |
| `docs/` | só documentação | `docs/be-33-checklist-deploy` |
| `ci/` | workflow, Docker, deploy | `ci/qa-05-migrations` |
| `chore/` | limpeza, sem mudar comportamento | `chore/remover-uploads` |

### Regras

- Sempre sai da `main` atualizada.
- Uma tarefa por branch. Se aparecer outro assunto, ele vai para outra branch.
- Uma branch terminada em `-wip` só guarda trabalho em andamento e não vira PR.

---

## 4. Commits

### Formato

```
<tipo>(<escopo>): <o que muda> (<CÓDIGO> #<issue>)
```

| Parte | O que é | Exemplo |
|---|---|---|
| `tipo` | `feat`, `fix`, `test`, `docs`, `ci`, `chore`, `refactor`, `merge` | `fix` |
| `escopo` | o módulo ou a tarefa | `busca` |
| descrição | em português, no presente, começando em minúscula | `tratar indice com nome de alias` |

Exemplo completo:

```
fix(busca): tratar indice com nome de alias no elasticsearch (BE-30 #52)
```

### Regras

- Um commit faz uma coisa só.
- Não usar `push --force` em branch que já está no GitHub sem combinar no PR.

---

## 5. Pull requests

| Item | Regra |
|---|---|
| Base | `main` (exceto release e hotfix) |
| Título | no formato do commit |
| Corpo | `Refs #<issue>` (ou `Closes #<issue>`), o que mudou e como testar |
| CI | verde: lint, testes unitários, e2e e build |
| Review | pelo menos uma aprovação de um mentor |
| Ajustes do review | commits novos na mesma branch, cada um citado na resposta |
| Branch atrás da `main` | `git merge origin/main`, sem rebase |
| Merge | feito por quem revisou; depois a branch pode ser apagada |

---

## 6. Release (subir para produção)

1. Abrir um PR de `main` para `producao`, com o título `release: <data>` e a lista dos PRs que entram.
2. Esperar o CI verde e a aprovação de um mentor.
3. Fazer o merge **sem squash**.
4. Fazer o deploy e conferir:
   - [`https://websaude.cloud/backend/health`](https://websaude.cloud/backend/health) responde `"status":"ok"`;
   - [`https://websaude.cloud/backend/estabelecimentos`](https://websaude.cloud/backend/estabelecimentos) traz resultados.

Se algo quebrar, a correção vai primeiro para a `main` e depois entra numa nova release.

---

## 7. Hotfix (correção urgente)

Use só quando o problema no ar é urgente e a `main` tem coisas que ainda não podem subir.

1. Criar a branch a partir da `producao`:
   ```bash
   git switch -c fix/<código>-<descrição> origin/producao
   ```
2. Abrir um PR para a `producao`, com review.
3. Logo depois, abrir um PR da mesma branch para a `main`.

---

## 8. Passo a passo do dia a dia

```bash
# 1. Atualizar e criar a branch
git fetch origin
git switch -c feat/be-34-rate-limit-proxy origin/main

# 2. Trabalhar e commitar
git add <arquivos>
git commit -m "feat(throttler): confiar no proxy do nginx (BE-34 #<issue>)"

# 3. Rodar as checagens antes de subir
npm run lint:ci
npm test
npm run test:e2e

# 4. Subir e abrir o PR para a main
git push -u origin feat/be-34-rate-limit-proxy

# 5. Se a main andou, trazer as mudanças
git fetch origin
git merge origin/main
```

---

## 9. O que não fazer

- Push direto na `main` ou na `producao`.
- `push --force` em branch publicada.
- Misturar duas tarefas na mesma branch.
- Abrir PR a partir de uma branch `-wip`.
- Corrigir direto na `producao` sem levar a correção para a `main`.
