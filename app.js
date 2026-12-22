// Mesma regra do módulo em src/concorrencia.js, em versão curta para
// a demonstração no navegador: a escrita só acontece se a versão
// atual ainda for a versão que a pessoa leu.
const inicial = { id: 1, nome: "Cliente de exemplo", telefone: "17999990000", observacao: "Cliente desde 2024", versao: 1 };
let guardado = { ...inicial };
const leituras = { ana: { ...inicial }, bruno: { ...inicial } };

const log = document.getElementById("log");

function mostrarGuardado() {
  document.getElementById("guardado").textContent = JSON.stringify(guardado, null, 2);
}

function registrar(texto, tipo) {
  const linha = document.createElement("div");
  linha.className = `linha-log ${tipo}`;
  const ponto = document.createElement("span");
  ponto.className = "ponto";
  linha.append(ponto, document.createTextNode(texto));
  log.prepend(linha);
}

function preencher(pessoa) {
  const leitura = leituras[pessoa];
  document.getElementById(`telefone-${pessoa}`).value = leitura.telefone;
  document.getElementById(`observacao-${pessoa}`).value = leitura.observacao;
  document.getElementById(`versao-${pessoa}`).textContent = `versão ${leitura.versao}`;
}

function reler(pessoa, nome) {
  leituras[pessoa] = { ...guardado };
  preencher(pessoa);
  registrar(`${nome} releu o cadastro e agora edita a partir da versão ${guardado.versao}.`, "ok");
}

function salvar(pessoa, nome) {
  const leitura = leituras[pessoa];
  const telefone = document.getElementById(`telefone-${pessoa}`).value.trim();
  const observacao = document.getElementById(`observacao-${pessoa}`).value.trim();
  if (guardado.versao !== leitura.versao) {
    registrar(
      `Conflito 409 para ${nome}: a edição partiu da versão ${leitura.versao}, mas o cadastro já está na versão ${guardado.versao}. Nada foi apagado. Relê o cadastro para decidir.`,
      "bloqueada",
    );
    return;
  }
  guardado = { ...guardado, telefone, observacao, versao: guardado.versao + 1 };
  leituras[pessoa] = { ...guardado };
  preencher(pessoa);
  mostrarGuardado();
  registrar(`${nome} salvou. O cadastro subiu para a versão ${guardado.versao}.`, "ok");
}

document.getElementById("salvar-ana").addEventListener("click", () => salvar("ana", "Ana"));
document.getElementById("salvar-bruno").addEventListener("click", () => salvar("bruno", "Bruno"));
document.getElementById("reler-ana").addEventListener("click", () => reler("ana", "Ana"));
document.getElementById("reler-bruno").addEventListener("click", () => reler("bruno", "Bruno"));
document.getElementById("reiniciar").addEventListener("click", () => {
  guardado = { ...inicial };
  leituras.ana = { ...inicial };
  leituras.bruno = { ...inicial };
  preencher("ana");
  preencher("bruno");
  mostrarGuardado();
  log.replaceChildren();
  registrar("Demonstração reiniciada: os dois editores leram a versão 1.", "ok");
});

preencher("ana");
preencher("bruno");
mostrarGuardado();
registrar("Os dois editores abriram o cadastro na versão 1. Altera um campo, salva com um deles e tenta salvar com o outro.", "ok");
