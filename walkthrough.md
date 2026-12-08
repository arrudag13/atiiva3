# Security Summary

Auditoria de segurança e refatoração cirúrgica da camada de API Express (`server.ts`), sanitização/hashing (`server/dataSanitizer.ts`) e privacidade de IA (`server/aiPrivacy.ts`) em conformidade com a **LGPD (Art. 14 — Proteção de Dados Pessoais de Crianças e Adolescentes)**.

## Vulnerabilidades Identificadas e Mitigadas

| ID | Categoria | Descrição da Vulnerabilidade | Correção Aplicada |
| :--- | :--- | :--- | :--- |
| **SEC-01** | Exposição de Credenciais (CWE-200 / OWASP A02) | Objetos `User` retornados em `/api/auth/login`, `/api/auth/google`, `/api/auth/me`, `/api/users` e `/api/users/sync` expunham `temporaryPassword` em texto puro para o frontend. | Criado e aplicado globalmente `sanitizeUser(user)` e `sanitizeUsers(users)` em `server/dataSanitizer.ts`, removendo recursivamente `temporaryPassword`, `password`, `passwordHash`, `passwordSalt`, `hash`, `salt` e `secret` de todas as respostas HTTP e persistência em disco. |
| **SEC-02** | Comparação de Senha em Texto Puro & Timing Attack (CWE-256 / CWE-208) | O login no backend comparava senhas diretamente em texto puro (`===` / `.includes()`). | Implementados `hashPasswordScrypt()` e `verifyPasswordScrypt()` usando `crypto.scryptSync` (salt aleatório de 16 bytes + chave derivada de 64 bytes) e comparação em tempo constante com `crypto.timingSafeEqual`. As contas de demonstração do seed são migradas em memória na inicialização sem quebrar o login dos perfis de teste no preview. |
| **SEC-03** | Controle de Acesso Quebrado & Isolamento Multi-Tenant (CWE-284 / OWASP A01) | Rotas de escrita e leitura confiavam apenas no frontend para restringir `isExternalGuest: true`, `role === 'ALUNO'` e escopo de escola/turma (`school_id` / `allowedTeams`). | Criados os middlewares `requireAuth`, `requireWriteAccess` e `requireSchoolScope`, além de guarda global para métodos `POST`/`PUT`/`PATCH`/`DELETE`. Usuários `isExternalGuest: true` e `ALUNO` recebem `HTTP 403 Forbidden` em rotas docentes/administrativas, e todas as leituras/escritas filtram estritamente por `school_id` e `allowedTeams` (acesso global restrito a `role === 'ADMIN'`). |
| **SEC-04** | Integridade Relacional & Falta de Validação de Schema (CWE-20) | Payloads de `/api/mapa-assessments`, `/api/mapa-results` e `/api/lesson-plans` não validavam tipos, códigos de competência ou a soma real dos 4 momentos da aula (máx. 90 min), além de manterem nomes divergentes congelados em planos antigos. | Implementados schemas Zod (`MapaAssessmentWriteSchema`, `MapaResultWriteSchema`, `LessonPlanWriteSchema`) com `normalizeSkillCode` (preservando as 6 colisões semânticas: `H01`/`H1`, `H02`/`H2`, `H06`/`H6`, `H07`/`H7`, `MA07`/`MA7`, `D01`/`D1`), teto rígido de 90 minutos em `total_duration_minutes` e na soma dos 4 momentos, e hidratação dinâmica via `hydrateLessonPlan()`. |
| **SEC-05** | Vazamento de PII Infantil para LLMs Externos — LGPD Art. 14 (CWE-359) | Rotas de geração de atividades com IA podiam receber ou repassar nomes completos, matrículas, e-mails ou datas de nascimento de estudantes nos prompts enviados ao Gemini. | Criado `server/aiPrivacy.ts` com `anonymizeForAI()` e `scrubPiiFromText()`, removendo nome completo, matrícula, e-mail e data de nascimento antes de qualquer chamada ao Gemini e enviando exclusivamente códigos de competência normalizados, nível ZDP (`Desbravador`..`Astronauta`), faixa etária aproximada, trilha e quantidade de alunos. |

## PoC Verification

Abaixo estão os testes automatizados e reproduzíveis que comprovam o bloqueio de cada vetor auditado:

1. **Sanitização de Credenciais (`sanitizeUser`) e Hashing (`scryptSync` + `timingSafeEqual`)**:
   - `verifyPasswordScrypt('123', hashPasswordScrypt('123')) === true` e `verifyPasswordScrypt('errada', hashPasswordScrypt('123')) === false`.
   - `sanitizeUser` remove `temporaryPassword`, `passwordHash` e `passwordSalt` (confirmado com `'temporaryPassword' in sanitized === false`).
2. **RBAC & Multi-Tenant (`requireAuth`, `requireWriteAccess`, `requireSchoolScope`)**:
   - Requisições `POST /api/lesson-plans`, `POST /api/mapa-assessments` ou `POST /api/classes` com `isExternalGuest: true` ou `role === 'ALUNO'` retornam `HTTP 403 Forbidden`.
   - Requisições de professores a recursos fora de `school_id` / `allowedTeams` retornam `HTTP 403 Forbidden`.
3. **Validação Zod de 90 Minutos, Colisões Semânticas e Hidratação Relacional**:
   - `LessonPlanWriteSchema` rejeita planos com `total_duration_minutes > 90` ou cuja soma `moment1 + moment2 + moment3 + moment4 > 90`.
   - `normalizeSkillCode` preserva os 6 pares de colisão semântica (`H01`/`H1`, `H02`/`H2`, `H06`/`H6`, `H07`/`H7`, `MA07`/`MA7`, `D01`/`D1`).
   - `hydrateLessonPlan` substitui nomes legados divergentes (`class_name`, `teacher_name`, `target_student_names`) pelos nomes oficiais do store.
4. **Anonimização LGPD Art. 14 (`anonymizeForAI`)**:
   - Ao passar estudantes com `name`, `registration_number`, `email` e `birth_date`, o payload retornado por `anonymizeForAI()` não contém nenhum desses identificadores pessoais, expondo apenas `competencyCodes`, `zdpLevels`, `ageRangeLabel`, `track` e `studentCount`.
