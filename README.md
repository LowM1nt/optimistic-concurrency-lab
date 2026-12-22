# Laboratório de Concorrência Otimista

Projeto pessoal de estudo sobre um problema comum em sistemas com mais de uma pessoa editando o mesmo cadastro: quem salva por último apaga, em silêncio, a alteração de quem salvou primeiro.

A solução demonstrada aqui é a concorrência otimista. Cada registro carrega uma versão. Quem lê recebe a versão junto com os dados e, ao salvar, informa a versão que leu. A escrita só acontece se a versão atual ainda for aquela. Se outra pessoa salvou no meio do caminho, a escrita é recusada com um conflito claro, o equivalente ao HTTP 409, mostrando o registro atual para a pessoa reler e decidir.

Demonstração interativa: https://lowm1nt.github.io/optimistic-concurrency-lab/

## O que o projeto faz

- Repositório em memória com registros versionados: todo registro nasce na versão 1 e cada escrita aceita sobe a versão em um.
- Escrita conferindo a versão esperada, com erro de conflito carregando a versão esperada, a versão atual e o registro atual.
- Retentativa que relê o registro e recalcula a alteração a partir do valor mais recente, com limite de tentativas.
- Comparação campo a campo entre o que a pessoa viu, o que ela quer salvar e o que está guardado, separando conflito de verdade de alteração que dá para juntar sem perda.
- Validações de entrada: versão inválida, alteração vazia e tentativa de trocar os campos `id` e `versao` são recusadas antes de qualquer escrita.
- Página de demonstração com dois editores disputando o mesmo cadastro, no padrão visual dos meus projetos pessoais e responsiva para celular e computador.

## Como rodar

Requer Node.js 18 ou mais recente. Não há dependências para instalar.

```bash
npm test
npm run exemplo
```

Para abrir a demonstração localmente, sirva a pasta `web` com qualquer servidor de arquivos estáticos, por exemplo:

```bash
npx serve web
```

## A mesma regra em SQL

Em um banco de dados, a conferência de versão cabe em uma única instrução, sem travar a linha durante toda a edição:

```sql
UPDATE registros
SET telefone = ?, observacao = ?, versao = versao + 1
WHERE id = ? AND versao = ?;
```

Zero linhas afetadas significa que outra pessoa salvou antes. Nesse caso, o caminho correto é devolver o conflito para a tela, e não tentar de novo em silêncio por cima.

## O que eu aprendi

- O conflito precisa ser visível para quem edita. Recusar a escrita sem mostrar o registro atual só troca a perda silenciosa por uma mensagem confusa.
- Retentar só faz sentido recalculando a alteração a partir do registro relido. Reenviar o valor velho por cima resolve o erro e recria o problema.
- Nem toda divergência é conflito: quando cada pessoa alterou um campo diferente, dá para juntar as alterações. Conflito de verdade é o mesmo campo mudando para valores diferentes dos dois lados.
- A cópia devolvida na leitura importa. Se quem lê consegue alterar o objeto guardado, o controle de versão vira enfeite.

## Estrutura

- `src/concorrencia.js`: lógica pura do repositório versionado, sem dependência de interface.
- `tests/concorrencia.test.js`: testes com o runner nativo do Node.
- `examples/uso.js`: exemplo executável com duas leituras simultâneas e um conflito.
- `web/`: demonstração interativa publicada no GitHub Pages.

## Licença

MIT.
