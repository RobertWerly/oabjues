// ============================================================================
// Busca de jurisprudência — OAB-ES × JUES. JavaScript de navegador, sem build.
//
// Três comportamentos aqui vêm de como o motor de busca funciona de fato, e
// não de escolha de interface:
//
//   avisos    filtrar pode AFROUXAR a pergunta e fazer a lista CRESCER (medido:
//             8 → 16 acórdãos ao escolher um magistrado). Sem exibir isso, o
//             advogado lê resultados que casam metade da pergunta achando que
//             casam ela inteira.
//   radicais  o grifo usa os lexemas que o servidor disse ter usado. Adivinhar
//             o alcance do stemmer no navegador já falhou duas vezes no app.
//   sem total a API não devolve contagem. O fim da lista é `tem_mais: false`,
//             nunca um zero que se confunde com "nada encontrado".
// ============================================================================
import { buscar, vocabulario, recentes, identificar, acordao as acordaoApi, temSessao,
         PAGINA_MAX, POR_PAGINA, DEMO, ErroApi }
  from "./api.js";
import { comBusca } from "./seletor.js";
import { abrirConvite } from "./convite.js";
import { JUES } from "./jues.js";
import { montarAcordao, erroAcordao } from "./acordaoVista.js";
import { esc, grifar, trecho, dataBr, dataCurta, classeDistintivo }
  from "./formato.js";
import { icone } from "./icones.js";

const $ = (id) => document.getElementById(id);
const form = $("form"), msgs = $("mensagens"), lista = $("resultados"), paginacao = $("paginacao");
let pagina = 1, camara = "", carregando = false;

if (DEMO) $("aviso-demo").hidden = false;

// ── seletor de câmara ─────────────────────────────────────────────────────
$("seg-camara").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-camara]");
  if (!b) return;
  camara = b.dataset.camara;
  for (const outro of $("seg-camara").querySelectorAll("button")) {
    outro.setAttribute("aria-pressed", String(outro === b));
  }
});

/**
 * Os botões de câmara, montados com o que o acervo tem NAQUELE recurso.
 *
 * Eram três botões escritos no HTML: Todas, 1ª Câmara, 2ª Câmara. Isso estava
 * errado além de duplicado — em revisão criminal e embargos infringentes o
 * órgão julgador não é "1ª Câmara Criminal", é "Câmaras Criminais Reunidas" e
 * "Reunidas - 1º Grupo Criminal". Nesses dois recursos, clicar em "1ª Câmara"
 * pedia um valor que não existe e a busca voltava vazia sem dizer por quê.
 *
 * A câmara escolhida é zerada quando não sobrevive à troca de recurso, pelo
 * mesmo motivo do período: filtro invisível que continua valendo é pior que
 * filtro nenhum.
 */
function montarCamaras(camaras) {
  const cx = $("seg-camara");
  const lista = camaras ?? [];
  if (!lista.includes(camara)) camara = "";
  cx.innerHTML = "";
  // No Recurso Inominado só há Turmas Recursais: o rótulo diz o que elas são.
  $("rotulo-camara").textContent = lista.length && lista.every((c) => c.startsWith("Turma Recursal")) ? "Turma" : "Câmara";
  const botao = (valor, rotulo) => {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.camara = valor;
    b.textContent = rotulo;
    b.setAttribute("aria-pressed", String(valor === camara));
    cx.appendChild(b);
  };
  botao("", "Todas");
  // "1ª Câmara Criminal" vira "1ª Câmara" no botão (e "1ª Câmara Cível"
  // também): a palavra se repete em todos e o ramo já está escolhido acima.
  // Nomes que não terminam nela aparecem inteiros.
  // No Recurso Inominado, «Turma Recursal - 1ª Turma» vira «1ª Turma».
  for (const c of lista) botao(c, c.replace(/ (Criminal|Cível)$/, "").replace(/^Turma Recursal - /, ""));
}

// ── utilidades ────────────────────────────────────────────────────────────
// esc, grifar, trecho, dataBr, dataCurta e classeDistintivo vivem em
// formato.js: a página do acórdão mostra o mesmo texto e usa as mesmas regras.

const NUM = new Intl.NumberFormat("pt-BR");

/**
 * "Página 3 de 7".
 *
 * `paginas` vem do servidor já limitado ao teto de 200, e não é o mesmo que
 * total/20: uma pesquisa com 8.235 acórdãos tem 412 páginas no acervo e 10
 * aqui. Escrever o número do acervo prometeria uma página que a própria API
 * recusa com 400.
 *
 * Sem `paginas` na resposta — API antiga, ou resposta sem contagem — mostra só
 * a página atual, como antes.
 */
function rotuloPagina(n, r) {
  return r?.paginas > 0 ? `Página ${n} de ${r.paginas}` : `Página ${n}`;
}

/**
 * Quantos acórdãos a resposta contém.
 *
 * É o número entregue, não o do acervo: no teto dá 200, abaixo dele dá o que
 * for. A API já entrega assim — o tamanho da fatia do acervo não sai de lá,
 * porque repetir a pergunta variando o filtro transformaria isso num mapa do
 * que existe.
 */
function rotuloTotal(r) {
  if (!(r?.total >= 0)) {
    return `${r.itens.length} ${r.itens.length === 1 ? "decisão" : "decisões"} nesta página`;
  }
  return `${NUM.format(r.total)} ${r.total === 1 ? "acórdão" : "acórdãos"}`;
}

/** Um aviso. O ícone do começo do texto fica fora dele, para alinhar; `tipo`
 *  é "" (neutro), "aviso-atencao" ou "aviso-erro". */
function caixaDeAviso(html, tipo = "") {
  const d = document.createElement("div");
  d.className = `aviso ${tipo}`.trim();
  const m = html.trim().match(/^(<svg[\s\S]*?<\/svg>)([\s\S]*)$/);
  d.innerHTML = m ? `${m[1]}<span>${m[2]}</span>` : `<span>${html}</span>`;
  return d;
}
function nota(html, tipo = "") {
  msgs.appendChild(caixaDeAviso(html, tipo));
}

function explicarAviso(a) {
  switch (a?.tipo) {
    case "conceitos_relaxados":
      return `${icone("atencao")}A busca foi <strong>afrouxada</strong>: muitos destes resultados casam apenas
        ${a.casaram} de ${a.de} partes da sua pergunta. Costuma acontecer quando um
        filtro remove os acórdãos que casavam a pergunta inteira —
        <strong>a lista pode ficar maior, não menor</strong>.`;
    case "processo_em_outro_recurso":
      return `${icone("info")}O processo <strong>${esc(a.numero ?? "")}</strong> existe no acervo, mas como
        <strong>${esc(a.recurso ?? "outro recurso")}</strong>. Troque o tipo de recurso.`;
    case "termo_ausente":
      return `${icone("info")}A palavra <strong>${esc(a.termo ?? "")}</strong> não aparece em nenhum acórdão do
        acervo${a.sugestao?.length ? ` — você quis dizer <strong>${esc(a.sugestao[0])}</strong>?` : "."}`;
    case "query_truncada":
      return `Sua pergunta foi cortada em ${a.limite} caracteres.`;
    default: return null;
  }
}

// ── um acórdão da lista ─────────────────────────────────────────────────────
// Uma linha com fio embaixo, sem caixa: número (copia), resultado, data,
// assunto, o trecho grifado, relator e câmara. Uma ação principal (ler o
// acórdão) e duas saídas discretas (TJES e JUES), cada uma dizendo para onde vai.
function cartao(item, radicais, rotuloRecurso, i = 0) {
  const el = document.createElement("article");
  el.className = "item";
  el.style.setProperty("--i", String(Math.min(i, 12)));
  el.innerHTML = `
    <div class="item-topo">
      <button type="button" class="numero" data-acao="copiar" title="Copiar o número do processo">
        ${esc(item.numero ?? "sem número")}${icone("copiar")}
      </button>
      <span class="selo ${classeDistintivo(item.resultado)}">${esc(item.resultado ?? "Sem resultado")}</span>
      <span class="item-data">${dataBr(item.data)}</span>
    </div>
    <h3 class="item-assunto">${esc(item.assunto ?? "Assunto não informado")}<small>${esc(rotuloRecurso)}</small></h3>
    ${item.inteiro_teor
      ? `<p class="item-trecho">${grifar(trecho(item.inteiro_teor), radicais)}</p>`
      : `<p class="item-trecho sem-texto">Texto integral não disponível: o acórdão não está no índice de jurisprudência do tribunal.</p>`}
    <div class="item-pe">
      <span class="item-relator"><b>${/^Turma Recursal/.test(item.camara ?? "") ? "Rel." : "Des."} ${esc(item.magistrado ?? "não informado")}</b>, ${esc(item.camara ?? "câmara não informada")}</span>
      <span class="item-acoes">
        <a class="externo" data-acao="tjes" target="_blank" rel="noopener noreferrer" title="Consulta processual no TJES">TJES ${icone("externo")}</a>
        <a class="externo" data-acao="jues" target="_blank" rel="noopener noreferrer" title="Jurimetria deste acórdão no JUES">JUES ${icone("externo")}</a>
        <a class="ler" data-acao="teor">${icone("livro")} Ler o acórdão</a>
      </span>
    </div>`;

  // Dois links, cada um dizendo para onde vai: o do JUES sai de `jues.js`, o
  // do TJES é a consulta processual pelo número.
  const numeros = (item.numero ?? "").replace(/\D/g, "");
  el.querySelector('[data-acao="jues"]').href = JUES.site("cartao");
  el.querySelector('[data-acao="tjes"]').href =
    `https://sistemas.tjes.jus.br/consultaprocessual/consulta/${numeros}`;

  el.querySelector('[data-acao="copiar"]').addEventListener("click", async (e) => {
    const b = e.currentTarget;
    try {
      await navigator.clipboard.writeText(item.numero ?? "");
      b.classList.add("copiado");
      b.querySelector("svg").outerHTML = icone("certo");
      setTimeout(() => { b.classList.remove("copiado"); b.querySelector("svg").outerHTML = icone("copiar"); }, 1500);
    } catch { /* sem permissão de área de transferência */ }
  });

  // "Ler o acórdão" é link de verdade (`/acordao/{id}`): abre em aba nova com
  // o meio do mouse, e o clique simples abre a vista sem sair da página.
  const aTeor = el.querySelector('[data-acao="teor"]');
  aTeor.href = `/acordao/${encodeURIComponent(item.id)}`;
  aTeor.dataset.id = item.id;

  // O card inteiro abre o acórdão (o dono, 16/12/2026): o clique em qualquer
  // ponto dele faz o mesmo que «Ler o acórdão». Ficam de fora o que já tem
  // ação própria (o número que copia, TJES, JUES) e o clique de quem está
  // selecionando um trecho para copiar.
  el.classList.add("item-clicavel");
  el.addEventListener("click", (e) => {
    if (e.target.closest("a, button")) return;
    if (String(window.getSelection?.() ?? "").trim()) return;
    aTeor.click();
  });

  return el;
}

// ── busca ─────────────────────────────────────────────────────────────────
/** Sugestões que preenchem o campo e já disparam a busca — quem chega na
 *  página em branco não sabe o que ela aceita. */
const EXEMPLOS = {
  penal: ["nulidade da busca domiciliar", "excesso de prazo", "prisão preventiva", "dosimetria da pena"],
  civel: ["dano moral", "negativação indevida", "plano de saúde", "atraso de voo"],
};

function estadoVazio({ inicial }) {
  lista.dataset.estado = inicial ? "inicial" : "vazio";
  lista.className = "";
  lista.innerHTML = `
    <div class="estado" data-papel="${inicial ? "inicial" : "vazio"}">
      <h2>${inicial
        ? "Comece por um termo, um número de processo ou um filtro"
        : "Nada encontrado para esta pesquisa"}</h2>
      <p>${inicial
        ? "A busca lê o inteiro teor dos acórdãos de mérito. Alguns pontos de partida:"
        : "Tente menos filtros, outro recurso ou uma destas buscas:"}</p>
      <div class="exemplos">
        ${EXEMPLOS[ramo].map((e) => `<button type="button" data-exemplo="${esc(e)}">${esc(e)}</button>`).join("")}
      </div>
    </div>
    <section id="recentes" class="recentes" aria-label="Últimos acórdãos"></section>`;
  for (const b of lista.querySelectorAll("[data-exemplo]")) {
    b.addEventListener("click", () => {
      $("q").value = b.dataset.exemplo;
      executar(1);
    });
  }
  carregarRecentes();
}

/** As últimas da janela, abaixo do estado vazio. A janela é do servidor: a
 *  resposta traz `desde` e `dias`, e a página só repete o que ele disse. */
async function carregarRecentes(n = 1) {
  const alvo = $("recentes");
  if (!alvo) return;
  // Antes da porta não há lista: `recentes` só responde a quem se identificou.
  // A identificação chama esta função de novo assim que abre a busca.
  if (!temSessao()) { alvo.innerHTML = ""; return; }
  const rotulo = $("recurso").selectedOptions[0]?.text ?? "";
  alvo.innerHTML = `<p class="carregando-linha"><span class="giro" aria-hidden="true"></span>Carregando os últimos acórdãos…</p>`;
  try {
    const r = await recentes($("recurso").value, n);
    const cabecalho = `
      <div class="recentes-cab">
        <h2>Julgados nos últimos ${r.dias ?? 7} dias: ${esc(rotulo)}</h2>
        <span class="desde">${r.total >= 0 ? `${NUM.format(r.total)} ${r.total === 1 ? "acórdão" : "acórdãos"}` : ""}${
          r.total >= 0 && r.desde ? " · " : ""}${r.desde ? `desde ${dataCurta(r.desde)}` : ""}</span>
      </div>`;
    if (!r.itens?.length) {
      // Caso real, não hipótese: em embargos infringentes o acervo pára quase
      // um mês atrás, e a janela vem vazia. Dizer isso é melhor que uma seção
      // com título e nada embaixo.
      alvo.innerHTML = `${cabecalho}
        <p class="vazio-compacto" data-papel="recentes-vazio">Nenhum acórdão de <strong>${esc(rotulo)}</strong> foi julgado
          ${r.desde ? `desde ${dataCurta(r.desde)}` : "no período"}. Use a busca acima para consultar o acervo inteiro.</p>`;
      return;
    }
    alvo.innerHTML = cabecalho;
    const itens = document.createElement("div");
    itens.className = "lista-acordaos chegando";
    r.itens.forEach((item, i) => itens.appendChild(cartao(item, [], rotulo, i)));
    alvo.appendChild(itens);

    // A janela pode ter mais que uma página, e o mesmo teto de 200 vale aqui.
    // Sem contagem na resposta, `tem_mais` é o único sinal de que há próxima —
    // por isso "Próxima" nasce desabilitada e só liga quando o servidor diz.
    const nav = document.createElement("nav");
    nav.className = "paginacao";
    nav.setAttribute("aria-label", "Paginação dos últimos acórdãos");
    nav.innerHTML = `
      <button type="button" class="botao botao-contorno botao-pequeno" data-ir="anterior" ${n <= 1 ? "disabled" : ""}>
        ${icone("esquerda")} Anterior</button>
      <span>${rotuloPagina(n, r)}</span>
      <button type="button" class="botao botao-contorno botao-pequeno" data-ir="proxima" ${r.tem_mais ? "" : "disabled"}>
        Próxima ${icone("direita")}</button>`;
    nav.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-ir]");
      if (!b || b.disabled) return;
      carregarRecentes(b.dataset.ir === "anterior" ? n - 1 : n + 1);
      alvo.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    alvo.appendChild(nav);

    if (!r.tem_mais && n >= PAGINA_MAX) {
      const teto = document.createElement("p");
      teto.className = "teto";
      teto.textContent = `Esta lista mostra até ${PAGINA_MAX * POR_PAGINA} acórdãos; use a busca para ir além.`;
      alvo.appendChild(teto);
    }
  } catch (e) {
    alvo.innerHTML = "";   // a lista é um extra; falhar nela não estraga a página
    if (sessaoVencida(e)) voltarAPorta();
  }
}

/** Dias atrás, em ISO — o formato que o contrato exige. */
function diasAtras(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
}

/** A janela de quem não pediu nada. É a mesma dos "últimos acórdãos" que a
 *  tela inicial já mostra, para as duas telas falarem do mesmo período. */
export const DIAS_PADRAO = 7;

/** Quantos dias a última busca cobriu por conta própria, ou 0 se o advogado
 *  escolheu o recorte. Lido por `executar` para escrever o aviso. */
let janelaImplicita = 0;

function montarPedido(n) {
  const p = { recurso: $("recurso").value, pagina: n };
  if (ramo === "civel" && $("area").value) p.area = $("area").value;
  const q = $("q").value.trim();
  if (q) p.q = q;
  if (camara) p.camara = camara;
  for (const c of ["assunto", "comarca", "magistrado"]) if ($(c).value) p[c] = $(c).value;
  // O interruptor só acrescenta a chave quando está ligado. Desligado é
  // "todos", e todos é a ausência do filtro — não um terceiro valor.
  if ($("so-favoravel").checked) p.desfecho = "favoravel";
  // Período em branco não vira chave. Mandar `dataInicio: ""` seria pior que
  // não mandar: no motor a string vazia vira NULL pelo `nullif` e o filtro
  // some — o pedido pareceria ter intervalo e não teria. Sem data, o pedido
  // sai exatamente como saía antes deste campo existir.
  const ini = $("data-inicio").value, fim = $("data-fim").value;
  if (ini) p.dataInicio = ini;
  if (fim) p.dataFim = fim;

  // ── SEM TERMO E SEM FILTRO: OS ÚLTIMOS 7 DIAS, DITOS EM VOZ ALTA ────────
  //
  // Antes, buscar com a caixa vazia mandava um pedido sem recorte nenhum. O
  // motor devolve do mais novo para o mais velho e a página corta em 200, então
  // o resultado PARECIA "os últimos dias" — mas era só o topo de uma lista de
  // milhares, e o corte caía onde calhasse. Ligar "só concedidas" e ver 200
  // acórdãos recentes dava a impressão de um recorte que ninguém tinha pedido.
  //
  // Agora o recorte existe de verdade e é o mesmo da tela inicial: 7 dias. O
  // aviso em `executar` diz qual é, e o botão limpa em um clique. Quem digita
  // termo ou escolhe qualquer filtro sai desta regra e pesquisa o acervo
  // inteiro — a janela é o padrão de quem não pediu nada, não uma trava.
  const escolheu = q || camara || ini || fim
    || ["assunto", "comarca", "magistrado"].some((c) => $(c).value);
  janelaImplicita = escolheu ? 0 : DIAS_PADRAO;
  if (janelaImplicita) p.dataInicio = diasAtras(janelaImplicita);

  return p;
}

async function executar(n) {
  if (carregando) return;
  carregando = true;
  $("enviar").disabled = true;
  msgs.innerHTML = "";
  lista.dataset.estado = "carregando";
  lista.className = "";
  lista.innerHTML = `<div class="carregando" data-papel="carregando" role="status">
    <span class="sr">Pesquisando…</span>
    ${'<div class="esqueleto" aria-hidden="true"><i></i><i></i><i></i><i></i></div>'.repeat(3)}</div>`;
  paginacao.hidden = true;

  const rotuloRecurso = $("recurso").selectedOptions[0]?.text ?? "";
  try {
    const r = await buscar(montarPedido(n));
    pagina = r.pagina ?? n;
    lista.innerHTML = "";

    for (const a of r.avisos ?? []) {
      const t = explicarAviso(a);
      if (t) nota(t, a.tipo === "conceitos_relaxados" ? "aviso-atencao" : "");
    }

    if (!r.itens?.length) {
      estadoVazio({ inicial: false });
      if (janelaImplicita) {
        nota(`${icone("calendario")}Nenhum acórdão nos
          <strong>últimos ${janelaImplicita} dias</strong>. Digite um termo ou
          escolha um filtro para pesquisar o acervo inteiro.`);
      }
      $("rotulo-pagina").textContent = "";
      return;
    }

    // O aviso da janela vem ANTES dos cartões e é a primeira coisa lida: o
    // recorte foi decisão da página, não do advogado, então ela tem que dizer.
    if (janelaImplicita) {
      const so = $("so-favoravel").checked
        ? ` <strong>${esc(($("rotulo-favoravel").textContent || "").replace(/^Só\s*/i, "").trim())}</strong>`
        : "";
      nota(`${icone("calendario")}Sem termo e sem filtro, esta
        busca mostra <strong>todos os acórdãos${so} dos últimos
        ${janelaImplicita} dias</strong> — de ${dataCurta(diasAtras(janelaImplicita))}
        até hoje. Digite um termo ou escolha um filtro para pesquisar o acervo
        inteiro.`);
    }

    lista.dataset.estado = "lista";
    lista.className = "lista-acordaos chegando";
    r.itens.forEach((item, i) => lista.appendChild(cartao(item, r.radicais, rotuloRecurso, i)));

    $("rotulo-pagina").textContent = rotuloTotal(r);
    paginacao.hidden = false;
    $("pagina-atual").textContent = rotuloPagina(pagina, r);
    $("anterior").disabled = pagina <= 1;
    $("proxima").disabled = !r.tem_mais || pagina >= PAGINA_MAX;
    // Acabar a lista não é aviso: o botão "Próxima" desabilitado já diz isso, e
    // uma tarja amarela no topo de uma página cheia de resultados parece
    // problema onde não há.
    if (r.tem_mais && pagina >= PAGINA_MAX) {
      nota(`${icone("info")}Esta pesquisa mostra até
        ${PAGINA_MAX * POR_PAGINA} acórdãos. Há mais no acervo —
        <strong>refine os filtros</strong> para chegar neles.`);
    }
  } catch (e) {
    lista.dataset.estado = "erro";
    lista.innerHTML = "";
    if (sessaoVencida(e)) {
      voltarAPorta();
    } else if (e instanceof ErroApi && e.status === 400) {
      nota(`${icone("erro")}Não foi possível pesquisar: ${esc(e.message)}`, "aviso-erro");
    } else if (e instanceof ErroApi && e.status === 429) {
      nota(`${icone("relogio")}Limite de consultas atingido. ${esc(e.message)}`, "aviso-atencao");
    } else {
      nota(`${icone("desligado")}O serviço de jurisprudência está indisponível no momento.`, "aviso-erro");
    }
  } finally {
    carregando = false;
    $("enviar").disabled = false;
  }
}

// ── vocabulário ───────────────────────────────────────────────────────────
function encher(sel, valores, vazio) {
  const atual = sel.value;
  sel.innerHTML = "";
  sel.add(new Option(vazio, ""));
  for (const v of valores ?? []) {
    if (typeof v === "string") sel.add(new Option(v, v));
    // `nome` na comarca, `rotulo` no desfecho — o vocabulário usa a palavra do
    // domínio de cada um, e o seletor aceita as duas em vez de exigir que a
    // API se dobre à forma do <select>.
    else if (v && typeof v === "object") sel.add(new Option(v.rotulo ?? v.nome, v.id));
  }
  if ([...sel.options].some((o) => o.value === atual)) sel.value = atual;
}

/**
 * As bordas do calendário — o acórdão mais antigo e o mais novo DO RECURSO.
 *
 * É por recurso e não do acervo porque as classes não cobrem o mesmo tempo
 * (medido: habeas corpus começa em 27/01/2022; apelação, só em 09/01/2024).
 * Uma borda única ofereceria a quem busca apelação dois anos inteiros em que
 * não existe uma única apelação para achar.
 *
 * Trocar o recurso pode deixar uma data escolhida fora da borda nova. Nesse
 * caso ela é apagada e o advogado é avisado — deixá-la travaria o formulário
 * na validação do navegador, com uma bolha nativa que não explica nada.
 */
function aplicarPeriodo(periodo) {
  const ini = $("data-inicio"), fim = $("data-fim");
  const min = periodo?.min ?? "", max = periodo?.max ?? "";
  let apagou = false;
  for (const el of [ini, fim]) {
    if (min) el.min = min; else el.removeAttribute("min");
    if (max) el.max = max; else el.removeAttribute("max");
    if (el.value && min && max && (el.value < min || el.value > max)) {
      el.value = "";
      apagou = true;
    }
  }
  $("dica-periodo").textContent = min && max
    ? `Acórdãos de ${dataBr(min)} a ${dataBr(max)}`
    : "";
  if (apagou) {
    nota(`${icone("calendario")}O período foi limpo: este tipo
      de recurso só tem acórdãos entre ${esc(dataBr(min))} e ${esc(dataBr(max))}.`);
  }
}

/**
 * O seletor de desembargador, separado pela composição VIGENTE das câmaras.
 *
 * São quatro titulares em cada uma — é a mesma lista que o aplicativo mostra
 * na tela de Desembargadores, colhida do site oficial do TJES. Todo o resto é
 * convocado ou substituto, tenha mil acórdãos na câmara ou nenhum: ter atuado
 * lá não é compor.
 *
 * Foi exatamente aí que as duas primeiras versões erraram. A primeira montou o
 * grupo a partir das câmaras em que o nome APARECE nos acórdãos; a segunda, da
 * coluna `camaras` do cadastro, que lista onde a pessoa compõe ou já compôs.
 * As duas leram rastro de atuação como se fosse composição, e por isso
 * dividiam 28 nomes em 19 e 9 — quando a câmara tem quatro.
 *
 * A ordem dentro do grupo é a oficial, não a alfabética, e vem pronta da API:
 * as duas telas mostram os titulares na mesma sequência.
 */
function encherMagistrados(sel, valores) {
  const atual = sel.value;
  sel.innerHTML = "";
  sel.add(new Option("Todos", ""));

  const lista = (valores ?? [])
    .map((v) => (typeof v === "string" ? { nome: v, camara: null } : v))
    .filter((v) => v && v.nome);

  const grupo = (rotulo, gente) => {
    if (!gente.length) return;
    const g = document.createElement("optgroup");
    g.label = rotulo;
    for (const m of gente) g.appendChild(new Option(m.nome, m.nome));
    sel.appendChild(g);
  };

  const camaras = [...new Set(lista.map((m) => m.camara).filter(Boolean))].sort();
  for (const c of camaras) grupo(c, lista.filter((m) => m.camara === c));
  // O cível não tem a lista de titulares: ali todos vêm sem câmara, e chamá-los
  // de convocados seria falso. Sem nenhum titular, a lista vai sem grupo.
  if (camaras.length) grupo("Substitutos e convocados", lista.filter((m) => !m.camara));
  else for (const m of lista) sel.add(new Option(m.nome, m.nome));

  if ([...sel.options].some((o) => o.value === atual)) sel.value = atual;
}

/**
 * O rótulo do interruptor, que muda com a classe processual.
 *
 * Habeas corpus é concedido, apelação é provida, revisão é procedente — e o
 * texto vem da API justamente para a página não ter esse vocabulário escrito
 * nela. Se a API não mandar (rota velha, ou recurso sem rótulo cadastrado), o
 * interruptor é escondido em vez de mostrar um texto genérico: melhor não
 * oferecer o filtro do que oferecê-lo com a palavra errada.
 */
function aplicarDesfecho(opcoes) {
  const favoravel = (opcoes ?? []).find((o) => o && o.id === "favoravel");
  const campo = $("campo-desfecho");
  if (!favoravel) {
    $("so-favoravel").checked = false;
    if (campo) campo.hidden = true;
    return;
  }
  if (campo) campo.hidden = false;
  $("rotulo-favoravel").textContent = `Só ${favoravel.rotulo.toLowerCase()}`;
}

/** Os seletores longos ganham campo de busca. São 94 assuntos, 59 comarcas e
 *  28 desembargadores — rolar até achar é o que isto resolve. */
function aplicarBusca() {
  comBusca($("recurso"), { placeholder: "Buscar recurso…" });
  comBusca($("area"), { placeholder: "Buscar área…" });
  comBusca($("assunto"), { placeholder: "Buscar assunto…" });
  comBusca($("comarca"), { placeholder: "Buscar comarca…" });
  comBusca($("magistrado"), { placeholder: "Buscar desembargador…" });
}

/**
 * As áreas do cível (os grupos do acervo, do mais julgado ao menos). A busca
 * cível sempre tem área, como no JUES: sem opção "Todas", e a tela já abre na
 * primeira. A escolhida fica se o recurso novo também a tiver.
 */
function encherAreas(areas) {
  const sel = $("area");
  const atual = sel.value;
  sel.innerHTML = "";
  for (const a of areas ?? []) {
    const o = new Option(a.nome, a.nome);
    if (a.palavras) o.title = a.palavras;
    sel.add(o);
  }
  if ([...sel.options].some((o) => o.value === atual)) sel.value = atual;
  return sel.value !== atual;
}

async function carregarVocabulario() {
  // Sem isto, assunto e comarca viram caixa de texto onde qualquer valor
  // devolve zero em silêncio — a comarca se disca por id, não por nome.
  try {
    const civel = ramo === "civel";
    let v = await vocabulario($("recurso").value, civel && $("area").value ? { area: $("area").value } : {});
    // A área do pedido saiu da lista (recurso novo) ou ainda não havia uma:
    // as opções de câmara, assunto e relator têm de ser as da área que ficou.
    if (civel && encherAreas(v.areas) && $("area").value) {
      v = await vocabulario($("recurso").value, { area: $("area").value });
    }
    montarCamaras(v.camara);
    encher($("assunto"), v.assunto, "Todos");
    encher($("comarca"), v.comarca, "Todas");
    encherMagistrados($("magistrado"), v.magistrado);
    aplicarDesfecho(v.desfecho);
    aplicarPeriodo(v.periodo);
    // O <select> foi repovoado; a caixa por cima precisa reler as opções.
    aplicarBusca();
    // O período pode ter sido apagado ao trocar de recurso, sem `change`.
    contarFiltros();
  } catch {
    // O elemento da nota não existe mais; o aviso vai para a área de mensagens.
    nota(`${icone("info")}Não foi possível carregar as opções de filtro. A busca por texto continua funcionando.`);
  }
}

form.addEventListener("submit", (e) => { e.preventDefault(); executar(1); });

// «Filtros» abre a área dos filtros de menos uso; o número diz quantos estão
// valendo, para filtro escondido nunca ser filtro esquecido.
$("abrir-filtros").addEventListener("click", () => {
  const abre = $("mais-filtros").hidden;
  $("mais-filtros").hidden = !abre;
  $("abrir-filtros").setAttribute("aria-expanded", String(abre));
});
function contarFiltros() {
  const n = ["assunto", "comarca", "magistrado", "data-inicio", "data-fim"].filter((c) => $(c).value).length
    + ($("so-favoravel").checked ? 1 : 0);
  $("filtros-ativos").textContent = String(n);
  $("filtros-ativos").hidden = n === 0;
}
form.addEventListener("change", contarFiltros);
// Campo inválido dentro dos filtros recolhidos: o navegador não consegue
// focar o que está escondido e a busca pareceria não responder. Abre antes.
form.addEventListener("invalid", (e) => {
  if ($("mais-filtros").hidden && $("mais-filtros").contains(e.target)) {
    $("mais-filtros").hidden = false;
    $("abrir-filtros").setAttribute("aria-expanded", "true");
  }
}, true);
form.addEventListener("reset", () => setTimeout(contarFiltros));
/** Penal ou cível: troca a lista de recursos, mostra a área e recarrega. */
let ramo = "penal";
const recursosPorRamo = { penal: [], civel: [] };
function encherRecursos() {
  const sel = $("recurso");
  sel.innerHTML = "";
  for (const r of recursosPorRamo[ramo]) sel.add(new Option(r.rotulo, r.id));
}
$("seg-ramo").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-ramo]");
  if (!b || b.dataset.ramo === ramo || !recursosPorRamo[b.dataset.ramo].length) return;
  ramo = b.dataset.ramo;
  for (const x of $("seg-ramo").querySelectorAll("button")) x.setAttribute("aria-pressed", String(x === b));
  $("campo-area").hidden = ramo !== "civel";
  $("area").innerHTML = "";
  camara = "";
  encherRecursos();
  aplicarBusca();
  carregarVocabulario();
  // As sugestões e a lista dos últimos são do ramo: trocam junto.
  if (lista.dataset.estado === "inicial" || lista.dataset.estado === "vazio") estadoVazio({ inicial: lista.dataset.estado === "inicial" });
});
$("area").addEventListener("change", () => carregarVocabulario());

$("recurso").addEventListener("change", () => {
  carregarVocabulario();
  // A lista é por recurso: trocar o recurso troca a lista.
  if (lista.dataset.estado === "inicial" || lista.dataset.estado === "vazio") carregarRecentes();
});
$("limpar").addEventListener("click", () => {
  form.reset();
  camara = "";
  for (const b of $("seg-camara").querySelectorAll("button")) {
    b.setAttribute("aria-pressed", String(b.dataset.camara === ""));
  }
  msgs.innerHTML = "";
  $("rotulo-pagina").textContent = "";
  paginacao.hidden = true;
  estadoVazio({ inicial: true });
  // Repõe as bordas do calendário: `form.reset()` devolve o recurso ao
  // primeiro da lista, e as bordas são por recurso.
  carregarVocabulario();
});
$("anterior").addEventListener("click", () => executar(Math.max(1, pagina - 1)));
$("proxima").addEventListener("click", () => executar(Math.min(PAGINA_MAX, pagina + 1)));

/**
 * O arranque. Os recursos vêm da API — a página não nasce sabendo quais são.
 *
 * É uma ida a mais na primeira carga, e é o preço de não ter o catálogo do
 * acervo escrito dentro do site da OAB. As duas cópias já tinham divergido: o
 * site dizia "Agravo em Execução" e "Embargos Infringentes"; o JurimetriaES,
 * "Agravo em Execução Penal" e "Embargos Infringentes e de Nulidade". A rota
 * responde com cache de uma hora, então a ida extra acontece uma vez.
 */
// ── identificação ─────────────────────────────────────────────────────────
/**
 * A porta. Sem identificar, não há busca — E NÃO SE GUARDA NADA.
 *
 * Até 10/09/2026 o "valido" era gravado no `localStorage`, e nas visitas
 * seguintes a porta era pulada. Estava errado por dois motivos, e o segundo é
 * o que importa:
 *
 *   1. NÃO ERA VERIFICAÇÃO. O que abria a porta era uma chave no navegador do
 *      próprio visitante, que ele escreve com uma linha no console. Bastava
 *      `localStorage.setItem('oabjus-advogado','{"inscricao":"1"}')`. A trava
 *      conferia um bilhete que o visitante emitia para si mesmo.
 *
 *   2. O FLUXO É OUTRO. O advogado chega REDIRECIONADO do site da OAB e se
 *      identifica ali, na hora. A verificação é sempre contra a base do
 *      convênio, a cada visita — não contra uma lembrança de uma visita
 *      passada. Uma inscrição cancelada, suspensa ou transferida continuava
 *      entrando enquanto o navegador não fosse limpo.
 *
 * Então: toda carga desta página passa pela porta, e toda porta passa pela
 * API. Sem `localStorage`, sem `sessionStorage`, sem cookie.
 *
 * O custo é uma chamada por visita. É `/identificar`, que só devolve
 * veredito, e o teto por hora continua valendo.
 */
const GUARDA = "oabjus-advogado";

/** Apaga o que as versões antigas deixaram gravado.
 *
 *  Nada mais lê essa chave, então ela não abre porta nenhuma — mas é o número
 *  de inscrição de uma pessoa parado no navegador dela sem servir a nada, e
 *  dado que não serve a nada não fica guardado. */
function limparGuardaAntiga() {
  try { localStorage.removeItem(GUARDA); } catch { /* armazenamento bloqueado */ }
}

const QUIETO = matchMedia("(prefers-reduced-motion: reduce)");

/** A carteira ganha o carimbo, fica um instante, e dá lugar à busca. Com
 *  «reduzir movimento» ligado, a troca é direta. */
function abrirBusca() {
  return new Promise((pronto) => {
    const carteira = $("form-identificacao");
    const trocar = () => {
      $("portao").hidden = true;
      $("tudo-da-busca").hidden = false;
      carteira.classList.remove("conferida", "saindo");
      $("q").focus({ preventScroll: true });
      window.scrollTo({ top: 0 });
      pronto();
    };
    if (QUIETO.matches) return trocar();
    carteira.classList.add("conferida");
    setTimeout(() => carteira.classList.add("saindo"), 850);
    setTimeout(trocar, 1250);
  });
}

/** A sessão da porta vale 2 horas, e só na memória desta página. Vencida, o
 *  BFF responde 401 com `campo: "sessao"` — e a resposta certa é a porta de
 *  novo, com o motivo, e não "serviço indisponível". */
function sessaoVencida(e) {
  return e instanceof ErroApi && e.status === 401 && e.campo === "sessao";
}

function voltarAPorta() {
  $("tudo-da-busca").hidden = true;
  $("portao").hidden = false;
  notaPortao(`${icone("relogio")}Sua identificação venceu.
    Confirme a inscrição e o CPF para continuar pesquisando.`, "");
}

function notaPortao(html, tipo = "aviso-erro") {
  const alvo = $("erro-identificacao");
  alvo.innerHTML = "";
  alvo.appendChild(caixaDeAviso(html, tipo));
}

async function tentarIdentificar(e) {
  e.preventDefault();
  const botao = $("entrar");
  const inscricao = $("inscricao").value.trim();
  const cpf = $("cpf").value.trim();
  const seccional = $("seccional").value;
  const nome = $("nome-advogado").value.trim();
  // A carteira é `novalidate` (o balão do navegador não combina com ela): o
  // campo vazio é dito aqui, e o foco vai para ele.
  if (!inscricao || !cpf) {
    const falta = !inscricao ? "inscricao" : "cpf";
    notaPortao(`${icone("erro")}Preencha ${!inscricao ? "a inscrição" : "o CPF"} para entrar.`);
    $(falta).setAttribute("aria-invalid", "true");
    $(falta).focus();
    return;
  }
  $("inscricao").removeAttribute("aria-invalid");
  $("cpf").removeAttribute("aria-invalid");

  botao.disabled = true;
  $("erro-identificacao").innerHTML = "";
  try {
    const r = await identificar({ inscricao, cpf, seccional, nome });
    switch (r.veredito) {
      case "valido":
        // Abre e pronto. Nada é gravado: a próxima visita pergunta de novo.
        await abrirBusca();
        // Os últimos acórdãos só agora: antes da porta eles não vinham.
        if (lista.dataset.estado === "inicial" || lista.dataset.estado === "vazio") carregarRecentes();
        // O convite vem DEPOIS de abrir a busca, não no lugar dela: quem
        // fechar sem ler já encontra a página pronta atrás. `recursos` sai do
        // <select> que a página acabou de encher — o texto fala do acervo
        // real, e não de um número escrito à mão que envelhece sozinho.
        abrirConvite({ recursos: $("recurso").options.length });
        return;
      case "cpf_nao_confere":
        // Dito com todas as letras, e não como "não consta": quem errou um
        // dígito do próprio CPF procuraria erro no número da OAB.
        notaPortao(`${icone("erro")}O <strong>CPF não
          confere</strong> com a inscrição <strong>${esc(r.inscricao ?? inscricao)}</strong>
          na base da OAB/${esc(r.seccional ?? seccional)}. Confira os dois números.`);
        return;
      case "nao_encontrado":
        notaPortao(`${icone("erro")}A inscrição
          <strong>${esc(r.inscricao ?? inscricao)}</strong> não consta da base da
          OAB/${esc(r.seccional ?? seccional)}. Confira o número e tente de novo.`);
        return;
      default:
        notaPortao(`${icone("erro")}Informe um número de inscrição válido — somente números.`);
        return;
    }
  } catch (err) {
    // 422 = `sem_base`: a API não tem a base daquela seccional, então não dá
    // para conferir. Isto JÁ FOI passagem, e era um furo: com {"seccional":"SP"}
    // qualquer número inventado abria a porta. Agora recusa, e diz a verdade —
    // "não existe" seria mentira, "não consigo conferir" é o que aconteceu.
    if (err instanceof ErroApi && err.status === 422 && err.veredito === "sem_cpf_na_base") {
      // A base do convênio não tem o CPF DESTA inscrição — 28 das 30.089 do
      // ES. Não é erro de quem digitou, e não abre a porta: liberar sem
      // conferir transformaria essas 28 em números que entram com qualquer
      // CPF, e a inscrição é dado público.
      notaPortao(`${icone("info")}A base da OAB/ES não tem
        o CPF vinculado a esta inscrição, então não conseguimos conferir os dois
        juntos. <a href="/suporte">Fale com o suporte</a> para liberar seu acesso.`);
    } else if (err instanceof ErroApi && err.status === 422) {
      notaPortao(`${icone("info")}Só conseguimos conferir
        inscrições da seccional do Espírito Santo. Se a sua é de outra seccional,
        fale com a OAB/ES.`);
    } else if (err instanceof ErroApi && err.status === 429) {
      notaPortao(`${icone("relogio")}Muitas tentativas
        seguidas deste dispositivo. Espere alguns minutos e tente de novo.`);
    } else if (err instanceof ErroApi && err.status === 400) {
      // A API diz QUAL campo caiu; repetir isso é a diferença entre corrigir
      // em um toque e conferir os dois campos no escuro.
      notaPortao(err.campo === "cpf"
        ? `${icone("erro")}<strong>CPF inválido.</strong> Confira os números digitados.`
        : `${icone("erro")}Informe um número de inscrição válido — somente números.`);
    } else {
      notaPortao(`${icone("desligado")}Não foi possível conferir a inscrição agora. Tente de novo em instantes.`);
    }
  } finally {
    botao.disabled = false;
  }
}

/** Máscara enquanto digita. Só formatação: o que vai para a API são os
 *  dígitos, e quem confere os verificadores é o contrato do outro lado. */
$("cpf").addEventListener("input", (e) => {
  const d = e.target.value.replace(/\D+/g, "").slice(0, 11);
  e.target.value = d
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d{1,2})$/, ".$1-$2");
});

$("form-identificacao").addEventListener("submit", tentarIdentificar);


// ── O ACÓRDÃO SEM SAIR DA PÁGINA ──────────────────────────────────────────
//
// O PROBLEMA, medido em produção: abrir um acórdão e voltar pedia a
// identificação de novo. A volta era `back_forward` mas o navegador NÃO
// restaurava do bfcache — `window.__marca` sumia, `#resultados` voltava a
// `inicial`, e a página reexecutava do zero. Reexecutar é passar pelo portão,
// porque o portão não guarda nada: é essa a regra, e ela não vai mudar.
//
// O QUE NÃO SERVIA:
//
//   · guardar um sinal no `localStorage` ou no `history.state` — é o mesmo
//     buraco que já foi fechado uma vez: quem escreve a chave no console
//     entra. A porta não pode conferir bilhete que o visitante emite;
//   · abrir em aba nova — resolve, mas muda o comportamento, e o pedido foi
//     explicitamente para não mudar mais nada;
//   · confiar no bfcache — medido: não acontece.
//
// O QUE SERVE: não descarregar a página. O clique comum passa a trocar a
// VISTA e empurrar o endereço com `pushState`; voltar é `popstate`, que não
// recarrega nada. A busca continua viva atrás, com filtros, resultados e
// página onde estavam.
//
// O ENDEREÇO CONTINUA SENDO `/acordao/{id}`. Copiar, favoritar, abrir em aba
// nova com o meio do mouse e recarregar continuam caindo na página própria,
// que não mudou uma linha do que faz. Por isso o link continua sendo um `<a
// href>` de verdade, e só o clique SEM modificador é interceptado — com
// Ctrl, Cmd, Shift ou botão do meio o navegador faz o que sempre fez.
const vista = $("vista-acordao");
const embutido = $("acordao-embutido");

/** O item que abriu o acórdão: ao voltar, o foco volta a ele. */
let ultimoAberto = null;

function mostrarBusca() {
  vista.hidden = true;
  $("tudo-da-busca").hidden = false;
  embutido.innerHTML = "";
  document.title = TITULO_BUSCA;
  const volta = ultimoAberto && lista.querySelector(`a[data-acao="teor"][data-id="${CSS.escape(ultimoAberto)}"]`);
  if (volta) {
    volta.focus({ preventScroll: true });
    volta.closest(".item")?.scrollIntoView({ block: "center" });
  }
}

async function mostrarAcordao(id) {
  $("tudo-da-busca").hidden = true;
  vista.hidden = false;
  vista.classList.remove("entrando");
  void vista.offsetWidth;
  vista.classList.add("entrando");
  embutido.innerHTML = `<p class="carregando-linha" role="status"><span class="giro" aria-hidden="true"></span>Carregando o acórdão…</p>`;
  window.scrollTo({ top: 0, behavior: "instant" });
  try {
    const d = await acordaoApi(id);
    // `false` no título: a aba continua sendo a da busca, que está viva atrás.
    montarAcordao(embutido, d, d.recurso_rotulo ?? "", false);
    embutido.querySelector(".numero-acordao")?.focus({ preventScroll: true });
  } catch (e) {
    erroAcordao(embutido,
      e instanceof ErroApi && e.status === 404 ? "Acórdão não encontrado"
        : "Não foi possível carregar o acórdão",
      e instanceof ErroApi && e.status === 404
        ? "Este acórdão não está disponível para consulta nesta base."
        : "Tente de novo em instantes.");
  }
}

const TITULO_BUSCA = document.title;

document.addEventListener("click", (e) => {
  // Só o clique simples. Modificador, botão do meio e teclado com Ctrl
  // continuam abrindo a página própria em aba nova, como qualquer link.
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest('a[data-acao="teor"]');
  if (!a || !a.getAttribute("href")?.startsWith("/acordao/")) return;
  e.preventDefault();
  const id = a.getAttribute("href").slice("/acordao/".length);
  ultimoAberto = a.dataset.id ?? null;
  history.pushState({ acordao: id }, "", a.getAttribute("href"));
  mostrarAcordao(id);
});

$("voltar-resultados").addEventListener("click", (e) => {
  e.preventDefault();
  history.back();
});

// Voltar e avançar. `state.acordao` diz qual vista aquela entrada era; sem
// ele, é a busca.
addEventListener("popstate", (ev) => {
  if (ev.state && ev.state.acordao) mostrarAcordao(ev.state.acordao);
  else mostrarBusca();
});

async function iniciar() {
  // A PORTA PRIMEIRO, antes de qualquer rede.
  //
  // Ela ficava depois do vocabulário, e isso tinha duas consequências: um
  // soluço na rede deixava a página muda — sem porta e sem busca — e a chave
  // que as versões antigas gravaram sobrevivia à visita. A porta não depende
  // de saber quais recursos existem; o vocabulário carrega atrás dela.
  limparGuardaAntiga();
  $("portao").hidden = false;

  const sel = $("recurso");
  try {
    const { recursos, seccionais } = await vocabulario(null, { ramo: "todos" });
    // `ramo` ausente é penal: a API antiga só tinha o criminal.
    for (const r of recursos ?? []) recursosPorRamo[r.ramo === "civel" ? "civel" : "penal"].push(r);
    if (!recursosPorRamo.civel.length) $("seg-ramo").closest(".campo-ramo").hidden = true;
    encherRecursos();
    // Só as seccionais que a API consegue CONFERIR. Oferecer uma sem base
    // seria prometer verificação que não existe.
    encher($("seccional"), (seccionais ?? []).map((x) => ({ id: x.uf, rotulo: `${x.nome} (${x.uf})` })), "");
    $("seccional").remove(0);   // tira o "" que `encher` põe na frente
  } catch {
    // Sem a lista não há busca possível: `recurso` é obrigatório no contrato.
    // Melhor dizer isso do que deixar um seletor vazio parecendo escolha.
    nota(`${icone("desligado")}O serviço de jurisprudência está indisponível no momento.`);
    return;
  }
  if (!sel.options.length) {
    nota(`${icone("desligado")}O serviço de jurisprudência não devolveu nenhum tipo de recurso.`);
    return;
  }
  aplicarBusca();

  estadoVazio({ inicial: true });
  await carregarVocabulario();
}

iniciar();
