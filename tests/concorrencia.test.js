import assert from "node:assert/strict";
import test from "node:test";

import {
  ConflitoDeVersao,
  RegistroNaoEncontrado,
  criarRepositorio,
} from "../src/concorrencia.js";

function repositorioPadrao() {
  return criarRepositorio([
    { id: 1, nome: "Ana", telefone: "17999990000", observacao: "Cliente desde 2024" },
  ]);
}

test("registro inicial nasce na versão 1, mesmo vindo com versão no objeto", () => {
  const repo = criarRepositorio([{ id: 7, nome: "Bruno", versao: 99 }]);
  assert.equal(repo.obter(7).versao, 1);
});

test("atualizar com a versão lida salva e sobe a versão", () => {
  const repo = repositorioPadrao();
  const lido = repo.obter(1);
  const salvo = repo.atualizar(1, lido.versao, { telefone: "17988880000" });
  assert.equal(salvo.telefone, "17988880000");
  assert.equal(salvo.versao, 2);
  assert.equal(repo.obter(1).versao, 2);
});

test("quem salva por último com versão velha recebe conflito 409", () => {
  const repo = repositorioPadrao();
  const leituraDaAna = repo.obter(1);
  const leituraDoBruno = repo.obter(1);
  repo.atualizar(1, leituraDaAna.versao, { observacao: "Pediu retorno na sexta" });
  assert.throws(
    () => repo.atualizar(1, leituraDoBruno.versao, { observacao: "Prefere contato por email" }),
    (erro) => {
      assert.ok(erro instanceof ConflitoDeVersao);
      assert.equal(erro.status, 409);
      assert.equal(erro.versaoEsperada, 1);
      assert.equal(erro.versaoAtual, 2);
      assert.equal(erro.registroAtual.observacao, "Pediu retorno na sexta");
      return true;
    },
  );
  // A escrita recusada não apagou a alteração de quem salvou primeiro.
  assert.equal(repo.obter(1).observacao, "Pediu retorno na sexta");
});

test("a cópia devolvida na leitura não altera o registro guardado", () => {
  const repo = repositorioPadrao();
  const lido = repo.obter(1);
  lido.nome = "Nome adulterado";
  assert.equal(repo.obter(1).nome, "Ana");
});

test("registro inexistente devolve erro 404 na leitura e na escrita", () => {
  const repo = repositorioPadrao();
  assert.throws(() => repo.obter(42), RegistroNaoEncontrado);
  assert.throws(() => repo.atualizar(42, 1, { nome: "X" }), (erro) => erro.status === 404);
});

test("versão esperada inválida é recusada antes de qualquer escrita", () => {
  const repo = repositorioPadrao();
  for (const versao of [0, -1, 1.5, "1", undefined]) {
    assert.throws(() => repo.atualizar(1, versao, { nome: "X" }), TypeError);
  }
  assert.equal(repo.obter(1).versao, 1);
});

test("alteração vazia ou tentando trocar id e versao é recusada", () => {
  const repo = repositorioPadrao();
  assert.throws(() => repo.atualizar(1, 1, {}), TypeError);
  assert.throws(() => repo.atualizar(1, 1, { id: 2 }), TypeError);
  assert.throws(() => repo.atualizar(1, 1, { versao: 10 }), TypeError);
  assert.equal(repo.obter(1).versao, 1);
});

test("retentativa relê o registro e salva sobre a versão nova", () => {
  const repo = repositorioPadrao();
  let primeiraTentativa = true;
  const resultado = repo.atualizarComRetentativa(1, (atual) => {
    if (primeiraTentativa) {
      primeiraTentativa = false;
      // Outra pessoa salva entre a leitura e a escrita da retentativa.
      repo.atualizar(1, atual.versao, { observacao: "Atualizado por outra pessoa" });
    }
    return { telefone: "17977770000" };
  });
  assert.equal(resultado.tentativas, 2);
  assert.equal(resultado.registro.telefone, "17977770000");
  // A alteração da outra pessoa foi preservada.
  assert.equal(resultado.registro.observacao, "Atualizado por outra pessoa");
  assert.equal(resultado.registro.versao, 3);
});

test("retentativa recalcula o valor a partir do registro mais recente", () => {
  const repo = criarRepositorio([{ id: 1, saldo: 100 }]);
  let primeiraTentativa = true;
  const resultado = repo.atualizarComRetentativa(1, (atual) => {
    if (primeiraTentativa) {
      primeiraTentativa = false;
      repo.atualizar(1, atual.versao, { saldo: 130 });
    }
    return { saldo: atual.saldo + 10 };
  });
  // 130 da outra escrita mais 10, e não 100 mais 10 por cima.
  assert.equal(resultado.registro.saldo, 140);
});

test("retentativa desiste depois do limite e devolve o último conflito", () => {
  const repo = repositorioPadrao();
  assert.throws(
    () =>
      repo.atualizarComRetentativa(
        1,
        (atual) => {
          repo.atualizar(1, atual.versao, { observacao: "Sempre outra pessoa antes" });
          return { telefone: "17977770000" };
        },
        { maxTentativas: 2 },
      ),
    ConflitoDeVersao,
  );
});

test("comparar campos separa conflito de verdade de alteração que dá para juntar", () => {
  const repo = repositorioPadrao();
  const base = { id: 1, versao: 1, nome: "Ana", telefone: "111", observacao: "Inicial" };
  const proposto = { ...base, telefone: "222", observacao: "Minha anotação" };
  const atual = { ...base, versao: 2, nome: "Ana Maria", observacao: "Anotação dela" };
  const divergencias = repo.compararCampos(base, proposto, atual);
  const porCampo = Object.fromEntries(divergencias.map((item) => [item.campo, item]));
  assert.equal(porCampo.telefone.conflito, false);
  assert.equal(porCampo.nome.conflito, false);
  assert.equal(porCampo.observacao.conflito, true);
  assert.equal(divergencias.length, 3);
});

test("dois lados mudando para o mesmo valor não é conflito", () => {
  const repo = repositorioPadrao();
  const base = { id: 1, versao: 1, nome: "Ana" };
  const divergencias = repo.compararCampos(
    base,
    { ...base, nome: "Ana Maria" },
    { ...base, versao: 2, nome: "Ana Maria" },
  );
  assert.equal(divergencias.length, 1);
  assert.equal(divergencias[0].conflito, false);
});

test("registro inicial duplicado ou sem id é recusado", () => {
  assert.throws(
    () => criarRepositorio([{ id: 1 }, { id: 1 }]),
    TypeError,
  );
  assert.throws(() => criarRepositorio([{ nome: "Sem id" }]), TypeError);
});

test("escritas seguidas sobem a versão uma a uma", () => {
  const repo = repositorioPadrao();
  let atual = repo.obter(1);
  for (let passo = 0; passo < 5; passo += 1) {
    atual = repo.atualizar(1, atual.versao, { observacao: `Revisão ${passo + 1}` });
  }
  assert.equal(atual.versao, 6);
});
