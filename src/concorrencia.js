// Laboratório de concorrência otimista.
//
// A ideia central: cada registro carrega uma versão. Quem lê recebe a
// versão junto com os dados e, ao salvar, informa a versão que leu.
// A escrita só acontece se a versão atual ainda for aquela. Se outra
// pessoa salvou no meio do caminho, a versão mudou e a escrita é
// recusada com conflito (o equivalente ao HTTP 409), em vez de apagar
// em silêncio o trabalho de quem salvou primeiro.
//
// Em SQL, a mesma regra cabe em uma única instrução:
//   UPDATE registros SET nome = ?, versao = versao + 1
//   WHERE id = ? AND versao = ?
// Zero linhas afetadas significa conflito, e não sucesso.

export class ConflitoDeVersao extends Error {
  constructor(id, versaoEsperada, versaoAtual, registroAtual) {
    super(
      `Conflito no registro ${id}: a escrita partiu da versão ${versaoEsperada}, ` +
        `mas a versão atual é ${versaoAtual}.`,
    );
    this.name = "ConflitoDeVersao";
    this.codigo = "CONFLITO_DE_VERSAO";
    this.status = 409;
    this.id = id;
    this.versaoEsperada = versaoEsperada;
    this.versaoAtual = versaoAtual;
    // O registro atual acompanha o erro para a tela mostrar o que
    // mudou, sem precisar de uma nova leitura.
    this.registroAtual = registroAtual;
  }
}

export class RegistroNaoEncontrado extends Error {
  constructor(id) {
    super(`Registro ${id} não encontrado.`);
    this.name = "RegistroNaoEncontrado";
    this.codigo = "REGISTRO_NAO_ENCONTRADO";
    this.status = 404;
    this.id = id;
  }
}

function validarVersao(versao) {
  if (!Number.isInteger(versao) || versao < 1) {
    throw new TypeError("A versão esperada precisa ser um número inteiro a partir de 1.");
  }
}

function validarAlteracoes(alteracoes) {
  if (alteracoes === null || typeof alteracoes !== "object" || Array.isArray(alteracoes)) {
    throw new TypeError("As alterações precisam ser um objeto com os campos novos.");
  }
  if (Object.keys(alteracoes).length === 0) {
    throw new TypeError("Informe ao menos um campo para alterar.");
  }
  if ("id" in alteracoes || "versao" in alteracoes) {
    throw new TypeError("Os campos id e versao são controlados pelo repositório.");
  }
}

export function criarRepositorio(registrosIniciais = []) {
  const registros = new Map();

  for (const registro of registrosIniciais) {
    if (registro === null || typeof registro !== "object" || registro.id === undefined) {
      throw new TypeError("Cada registro inicial precisa ter um id.");
    }
    if (registros.has(registro.id)) {
      throw new TypeError(`Registro inicial duplicado: ${registro.id}.`);
    }
    // Todo registro nasce na versão 1, mesmo se vier com versão no objeto.
    const { versao: _descartada, ...dados } = registro;
    registros.set(registro.id, { ...dados, versao: 1 });
  }

  function copiar(registro) {
    return { ...registro };
  }

  function obter(id) {
    const registro = registros.get(id);
    if (!registro) {
      throw new RegistroNaoEncontrado(id);
    }
    // Devolve uma cópia: quem lê não altera o registro guardado.
    return copiar(registro);
  }

  function atualizar(id, versaoEsperada, alteracoes) {
    validarVersao(versaoEsperada);
    validarAlteracoes(alteracoes);
    const atual = registros.get(id);
    if (!atual) {
      throw new RegistroNaoEncontrado(id);
    }
    if (atual.versao !== versaoEsperada) {
      throw new ConflitoDeVersao(id, versaoEsperada, atual.versao, copiar(atual));
    }
    const atualizado = { ...atual, ...alteracoes, id: atual.id, versao: atual.versao + 1 };
    registros.set(id, atualizado);
    return copiar(atualizado);
  }

  // Relê e tenta de novo quando outra escrita vence a corrida.
  // A função de alteração recebe o registro mais recente a cada
  // tentativa, para recalcular o novo valor a partir dele, e não a
  // partir de uma cópia velha. Devolve o registro salvo e o número
  // de tentativas usadas.
  function atualizarComRetentativa(id, montarAlteracoes, { maxTentativas = 3 } = {}) {
    if (typeof montarAlteracoes !== "function") {
      throw new TypeError("Informe uma função que monta as alterações a partir do registro atual.");
    }
    if (!Number.isInteger(maxTentativas) || maxTentativas < 1) {
      throw new TypeError("O limite de tentativas precisa ser um número inteiro a partir de 1.");
    }
    let ultimoConflito = null;
    for (let tentativa = 1; tentativa <= maxTentativas; tentativa += 1) {
      const atual = obter(id);
      try {
        const salvo = atualizar(id, atual.versao, montarAlteracoes(copiar(atual)));
        return { registro: salvo, tentativas: tentativa };
      } catch (erro) {
        if (!(erro instanceof ConflitoDeVersao)) {
          throw erro;
        }
        ultimoConflito = erro;
      }
    }
    throw ultimoConflito;
  }

  // Compara o que a pessoa viu, o que ela quer salvar e o que está
  // guardado agora, campo a campo. Serve para a tela de conflito
  // mostrar somente os campos que realmente divergem.
  function compararCampos(base, proposto, atual) {
    const campos = new Set([
      ...Object.keys(base ?? {}),
      ...Object.keys(proposto ?? {}),
      ...Object.keys(atual ?? {}),
    ]);
    campos.delete("id");
    campos.delete("versao");
    const divergencias = [];
    for (const campo of campos) {
      const valorBase = base?.[campo];
      const valorProposto = proposto?.[campo];
      const valorAtual = atual?.[campo];
      const euMudei = !Object.is(valorBase, valorProposto);
      const outraPessoaMudou = !Object.is(valorBase, valorAtual);
      if (!euMudei && !outraPessoaMudou) {
        continue;
      }
      divergencias.push({
        campo,
        base: valorBase,
        proposto: valorProposto,
        atual: valorAtual,
        // Conflito de verdade é os dois lados mudarem o mesmo campo
        // para valores diferentes. Se só um lado mudou, dá para
        // juntar as alterações sem perder nada.
        conflito: euMudei && outraPessoaMudou && !Object.is(valorProposto, valorAtual),
      });
    }
    return divergencias;
  }

  return { obter, atualizar, atualizarComRetentativa, compararCampos };
}
