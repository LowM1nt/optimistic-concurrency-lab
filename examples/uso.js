import { ConflitoDeVersao, criarRepositorio } from "../src/concorrencia.js";

const repo = criarRepositorio([
  { id: 1, nome: "Ana", telefone: "17999990000", observacao: "Cliente desde 2024" },
]);

// Duas pessoas abrem o mesmo cadastro ao mesmo tempo.
const leituraDaAna = repo.obter(1);
const leituraDoBruno = repo.obter(1);
console.log("As duas leituras partiram da versão", leituraDaAna.versao);

// Ana salva primeiro.
const salvo = repo.atualizar(1, leituraDaAna.versao, {
  observacao: "Pediu retorno na sexta",
});
console.log("Ana salvou. Nova versão:", salvo.versao);

// Bruno tenta salvar a partir da leitura velha e recebe conflito,
// em vez de apagar a observação da Ana em silêncio.
try {
  repo.atualizar(1, leituraDoBruno.versao, { telefone: "17988880000" });
} catch (erro) {
  if (erro instanceof ConflitoDeVersao) {
    console.log(
      `Bruno recebeu conflito ${erro.status}: esperava a versão ${erro.versaoEsperada}, ` +
        `a atual é ${erro.versaoAtual}. Observação guardada: "${erro.registroAtual.observacao}".`,
    );
  } else {
    throw erro;
  }
}

// Bruno relê, confere e salva a alteração dele sobre a versão nova.
const resultado = repo.atualizarComRetentativa(1, () => ({ telefone: "17988880000" }));
console.log("Bruno salvou na tentativa", resultado.tentativas, "versão", resultado.registro.versao);
console.log("Registro final:", resultado.registro);
