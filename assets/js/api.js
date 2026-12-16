// ============================================================================
// Cliente da API de jurisprudência — protótipo OAB-ES.
//
// O navegador NUNCA fala com o JurimetriaES direto. Ele chama o BFF da própria
// OAB (bff/jurisprudencia.php), que guarda a chave e assina com HMAC. É a
// única forma de "só funciona no site da OAB" ser verdade: Origin e Referer
// são cabeçalhos que um curl escolhe.
//
// Trocar DEMO por real é trocar BASE — nada mais neste arquivo muda.
// ============================================================================

/**
 * Onde o BFF está publicado.
 *
 * O padrão é relativo à página, que funciona quando os dois ficam lado a lado.
 * No portal da OAB dificilmente ficam: a página vai numa rota (`/jurisprudencia/`)
 * e o PHP em outra. Para apontar sem mexer em JavaScript, ponha no HTML:
 *
 *     <meta name="oabjus-bff" content="/servicos/jurisprudencia-bff.php">
 *
 * Aceita caminho absoluto do site ou URL inteira.
 *
 * O padrão é ABSOLUTO, e precisa ser: a página do acórdão vive em
 * `/acordao/{id}`, e um caminho relativo ali resolveria para
 * `/acordao/bff/jurisprudencia.php`, que não existe — 404 em tudo, sem dizer
 * por quê. Se o portal publicar as páginas numa subpasta, a <meta> acima é o
 * lugar de corrigir, e ela continua aceitando caminho ou URL inteira.
 */
const BASE = document.querySelector('meta[name="oabjus-bff"]')?.content?.trim()
  || "/bff/jurisprudencia.php";

/**
 * A página fala com o backend por padrão. `?demo=1` força os dados fictícios,
 * para ver a tela sem BFF publicado.
 *
 * Era o contrário enquanto a chave não existia: o padrão era demonstração e
 * `?demo=0` ligava o serviço. Com o BFF no ar, o padrão certo é o real —
 * senão o site publicado mostra acórdão inventado para quem não souber do
 * parâmetro.
 */
export const DEMO = new URLSearchParams(location.search).get("demo") === "1";

// A lista de recursos NÃO mora aqui. Ela vem de `vocabulario()` sem argumento,
// junto com os rótulos. Escrevê-la neste arquivo era ter o catálogo do acervo
// em dois lugares — e os dois já tinham divergido: aqui dizia "Agravo em
// Execução" e "Embargos Infringentes", o JurimetriaES diz "Agravo em Execução
// Penal" e "Embargos Infringentes e de Nulidade".

export const POR_PAGINA = 20;
export const PAGINA_MAX = 10;

/**
 * A sessão que o BFF entrega quando a identificação dá `valido`.
 *
 * Mora NESTA variável e em mais lugar nenhum: sem cookie, sem localStorage,
 * sem sessionStorage. Recarregou a página, ela some e a porta pergunta de novo
 * — a regra desde 10/09/2026. `busca` e `recentes` só respondem com ela.
 */
let sessao = null;

/** Já passou pela porta nesta página? */
export function temSessao() {
  return sessao !== null || DEMO;
}

export class ErroApi extends Error {
  constructor(mensagem, status, campo, veredito) {
    super(mensagem);
    this.status = status;
    this.campo = campo;
    // O veredito vem no corpo mesmo quando o status é de erro (422 de
    // `sem_base` e de `sem_cpf_na_base` são casos diferentes com o mesmo
    // número). Sem ele, a porta teria que adivinhar qual dos dois foi.
    this.veredito = veredito;
  }
}

/**
 * `rota` é a rota canônica — o que o BFF assina. `params` são os extras, que
 * viajam como parâmetros de verdade.
 *
 * Os dois foram separados porque juntá-los estava quebrado: `vocabulario&recurso=x`
 * ia inteiro dentro de `?rota=`, chegava ao BFF como uma rota só e caía na
 * allowlist dele. Só `busca` funcionava; vocabulário e recentes davam 400.
 */
async function chamar(rota, params = {}, opcoes = {}) {
  const q = Object.entries(params)
    .map(([k, v]) => `&${k}=${encodeURIComponent(v)}`).join("");
  let r;
  const cabecalhos = { ...(opcoes.headers ?? {}), ...(sessao ? { "x-oabjus-sessao": sessao } : {}) };
  try {
    r = await fetch(`${BASE}?rota=${encodeURIComponent(rota)}${q}`, { ...opcoes, headers: cabecalhos });
  } catch {
    throw new ErroApi("não foi possível falar com o servidor", 0);
  }
  let corpo = null;
  try { corpo = await r.json(); } catch { /* resposta sem JSON */ }
  if (!r.ok) {
    // Sessão vencida ou ausente: esquece a que havia, e a página volta à porta.
    if (r.status === 401 && corpo?.campo === "sessao") sessao = null;
    throw new ErroApi(corpo?.erro ?? `erro ${r.status}`, r.status, corpo?.campo, corpo?.veredito);
  }
  return corpo ?? {};
}

export async function buscar(pedido) {
  if (DEMO) return demoBuscar(pedido);
  return chamar("busca", {}, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(pedido),
  });
}

/**
 * Verifica a inscrição contra a base que a OAB cedeu (30.089 do ES).
 *
 * O `cliente` da trava de tentativas NÃO sai daqui: quem o calcula é o BFF,
 * a partir do IP, e ele apaga o que vier do navegador. Mandar um daqui não
 * adiantaria nada — e é essa a intenção.
 *
 * Vereditos: `valido` · `nao_encontrado` · `sem_base` (não temos a base
 * daquela seccional) · `inscricao_invalida` (400) · `muitas_tentativas` (429).
 */
export async function identificar({ inscricao, cpf, seccional, nome }) {
  if (DEMO) return demoIdentificar(inscricao, cpf);
  const r = await chamar("identificar", {}, {
    method: "POST",
    headers: { "content-type": "application/json" },
    // O CPF vai no CORPO de um POST, nunca em query string: query string
    // entra no histórico do navegador, no Referer e no log de qualquer proxy
    // no caminho. O corpo, não.
    body: JSON.stringify({ inscricao, cpf, seccional, nome: nome || null }),
  });
  // A sessão fica na variável do módulo e NÃO volta para quem chamou: a
  // página não tem o que fazer com ela além de deixá-la aqui.
  if (r?.veredito === "valido" && typeof r.sessao === "string") sessao = r.sessao;
  const { sessao: _, ...resto } = r ?? {};
  return resto;
}

export async function acordao(id) {
  if (DEMO) return demoAcordao(id);
  return chamar(`acordao/${encodeURIComponent(id)}`);
}

/** Sem `recurso`, devolve só a lista de recursos — que é o que a página precisa
 *  antes de poder escolher um. Com ele, devolve o vocabulário daquele recurso
 *  (que também traz a lista, para a página não precisar de duas idas). */
/** `extra`: `{ ramo: "todos" }` traz também os recursos cíveis; `{ area }` recorta o cível por área. */
export async function vocabulario(recurso, extra = {}) {
  if (DEMO) return demoVocabulario(recurso, extra);
  const q = recurso ? { recurso } : {};
  if (extra.ramo) q.ramo = extra.ramo;
  if (extra.area) q.area = extra.area;
  return chamar("vocabulario", q);
}

/** As últimas jurisprudências da janela que o SERVIDOR define. O intervalo de
 *  datas existe em /busca e NÃO existe aqui: a rota recusa `dataInicio` e
 *  `dataFim`, para a janela dos 7 dias não poder ser trocada em trânsito. */
export async function recentes(recurso, pagina = 1) {
  if (DEMO) return demoRecentes(recurso, pagina);
  // O recurso vai no CAMINHO porque a assinatura cobre a rota e não a query:
  // trocá-lo em trânsito serviria outra lista e gravaria o recurso errado no
  // log, que é a única trilha de auditoria que existe.
  return chamar(`recentes/${encodeURIComponent(recurso)}`, { pagina });
}

// ─────────────────────────────────────────────────────────────────────────────
// Modo demonstração.
//
// Os acórdãos abaixo são FICTÍCIOS, escritos para exercitar o formato — não são
// decisões reais do TJES. Servem para ver a página funcionando antes de a chave
// existir. Os números de processo seguem o padrão CNJ mas não correspondem a
// processo nenhum.
//
// O formato replica o da API de verdade, incluindo `avisos` e `radicais`, que
// são justamente as partes que um mock preguiçoso esqueceria.
// ─────────────────────────────────────────────────────────────────────────────
const DEMO_ITENS = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    numero: "5000000-11.2025.8.08.0000",
    data: "2025-11-04",
    magistrado: "DESEMBARGADOR EXEMPLO PRIMEIRO",
    camara: "1ª Câmara Criminal",
    assunto: "Habeas Corpus - Cabimento",
    resultado: "Concedida",
    inteiro_teor:
      "ESTADO DO ESPÍRITO SANTO\nPODER JUDICIÁRIO\n\n\n\nTRIBUNAL DE JUSTIÇA\n" +
      "PROCESSO Nº 5000000-11.2025.8.08.0000\n\n\n" +
      "EMENTA FICTÍCIA — HABEAS CORPUS. TRÁFICO DE DROGAS. BUSCA DOMICILIAR SEM " +
      "MANDADO. AUSÊNCIA DE FUNDADAS RAZÕES ANTERIORES AO INGRESSO. NULIDADE DA " +
      "DILIGÊNCIA E DAS PROVAS DELA DERIVADAS. ORDEM CONCEDIDA.\n\n" +
      "1. O ingresso em domicílio sem mandado exige justa causa demonstrada por " +
      "elementos concretos anteriores à diligência, não bastando a alegação " +
      "genérica de atitude suspeita.\n" +
      "2. Não comprovada a existência de fundadas razões prévias, impõe-se o " +
      "reconhecimento da nulidade da busca domiciliar e o desentranhamento das " +
      "provas dela decorrentes.\n" +
      "3. Ordem concedida para trancar a ação penal.\n\n" +
      "RELATÓRIO\n\nTrata-se de habeas corpus impetrado em favor do paciente, " +
      "no qual se alega a nulidade da busca domiciliar realizada sem mandado " +
      "judicial.\n\nVOTO\n\nA jurisprudência exige justa causa prévia e " +
      "demonstrável para o ingresso em domicílio. No caso, os elementos " +
      "anteriores à diligência não foram demonstrados.\n\nDISPOSITIVO\n\n" +
      "Ante o exposto, concede-se a ordem.",
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    numero: "5000000-22.2025.8.08.0000",
    data: "2025-09-18",
    magistrado: "DESEMBARGADORA EXEMPLO SEGUNDA",
    camara: "2ª Câmara Criminal",
    assunto: "Habeas Corpus - Prisão Preventiva",
    resultado: "Não concedida",
    inteiro_teor:
      "ESTADO DO ESPÍRITO SANTO\nPODER JUDICIÁRIO\n\n\n\nTRIBUNAL DE JUSTIÇA\n" +
      "PROCESSO Nº 5000000-22.2025.8.08.0000\n\n\n" +
      "EMENTA FICTÍCIA — HABEAS CORPUS. PRISÃO PREVENTIVA. NULIDADE DA BUSCA " +
      "DOMICILIAR ALEGADA. CONSENTIMENTO VÁLIDO DO MORADOR REGISTRADO EM " +
      "GRAVAÇÃO. SEGREGAÇÃO FUNDAMENTADA. ORDEM DENEGADA.\n\n" +
      "1. Havendo consentimento do morador documentado em gravação audiovisual, " +
      "não há falar em nulidade da diligência.\n" +
      "2. A custódia cautelar está fundamentada em elementos concretos.\n" +
      "3. Ordem denegada.",
  },
  {
    id: "00000000-0000-4000-8000-000000000003",
    numero: "5000000-33.2024.8.08.0000",
    data: "2024-06-27",
    magistrado: "DESEMBARGADOR EXEMPLO PRIMEIRO",
    camara: "1ª Câmara Criminal",
    assunto: "Habeas Corpus - Excesso de Prazo",
    resultado: "Concedida parcialmente",
    inteiro_teor:
      "ESTADO DO ESPÍRITO SANTO\nPODER JUDICIÁRIO\n\n\n\nTRIBUNAL DE JUSTIÇA\n" +
      "PROCESSO Nº 5000000-33.2024.8.08.0000\n\n\n" +
      "EMENTA FICTÍCIA — HABEAS CORPUS. EXCESSO DE PRAZO NA FORMAÇÃO DA CULPA. " +
      "FEITO PARALISADO POR MAIS DE CENTO E OITENTA DIAS SEM CAUSA ATRIBUÍVEL À " +
      "DEFESA. ORDEM PARCIALMENTE CONCEDIDA.\n\n" +
      "1. A demora não decorreu da complexidade do feito nem de ato da defesa.\n" +
      "2. Substituição da preventiva por medidas cautelares diversas.",
  },
];

function pausa(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function demoBuscar(pedido) {
  await pausa(320);
  const termo = (pedido.q ?? "").toLowerCase();
  let itens = DEMO_ITENS;
  if (pedido.camara) itens = itens.filter((i) => i.camara === pedido.camara);
  if (pedido.magistrado) itens = itens.filter((i) => i.magistrado === pedido.magistrado);
  // O período com as duas pontas inclusivas, como no motor. Comparação de
  // string basta porque as datas são ISO — é a mesma ordem.
  if (pedido.dataInicio) itens = itens.filter((i) => i.data >= pedido.dataInicio);
  if (pedido.dataFim) itens = itens.filter((i) => i.data <= pedido.dataFim);
  if (termo) {
    itens = itens.filter((i) => i.inteiro_teor.toLowerCase().includes(termo.split(/\s+/)[0]));
  }
  const avisos = [];
  // Reproduz o aviso que mais importa: filtrar pode afrouxar a pergunta, e
  // sem isso a lista cresce sem explicação.
  if (pedido.magistrado && termo.split(/\s+/).length > 1) {
    avisos.push({ tipo: "conceitos_relaxados", casaram: 1, de: 2 });
  }
  const radicais = termo
    ? termo.split(/\s+/).filter((t) => t.length > 3).map((t) => t.slice(0, 6))
    : [];
  const pagina = pedido.pagina ?? 1;
  return {
    itens: pagina === 1 ? itens : [],
    pagina,
    tamanho: POR_PAGINA,
    tem_mais: false,
    avisos,
    radicais,
  };
}

async function demoIdentificar(inscricao, cpf) {
  await pausa(300);
  // Na demonstração, número par vale e ímpar não — para as duas telas
  // aparecerem sem depender da base de verdade. O CPF entra na conta para o
  // caminho de "não confere" também ser demonstrável: CPF terminado em 0
  // diverge.
  const n = parseInt(String(inscricao).replace(/\D/g, ""), 10);
  if (!Number.isFinite(n)) return { veredito: "inscricao_invalida" };
  const d = String(cpf ?? "").replace(/\D/g, "");
  if (d.length !== 11) return { veredito: "inscricao_invalida" };
  if (n % 2 !== 0) return { veredito: "nao_encontrado", inscricao: String(n), seccional: "ES" };
  if (d.endsWith("0")) return { veredito: "cpf_nao_confere", inscricao: String(n), seccional: "ES" };
  return { veredito: "valido", inscricao: String(n), seccional: "ES" };
}

async function demoAcordao(id) {
  await pausa(260);
  const i = DEMO_ITENS.find((x) => x.id === id);
  if (!i) throw new ErroApi("acórdão não encontrado", 404);
  // `recurso_rotulo` acompanha o acórdão de verdade: a página do acórdão lê o
  // rótulo da resposta, não de uma lista escrita nela.
  return { ...i, recurso: "habeas_corpus", recurso_rotulo: "Habeas Corpus" };
}

async function demoRecentes(recurso, pagina) {
  await pausa(280);
  // embargos_infringentes é o caso real que a medição achou: zero acórdãos na
  // janela de 7 dias, porque o acervo desse recurso pára quase um mês atrás.
  // A demonstração reproduz isso de propósito — é o estado que a página
  // precisa saber desenhar.
  const vazio = recurso === "embargos_infringentes";
  const desde = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
  return {
    itens: vazio || pagina > 1 ? [] : DEMO_ITENS,
    pagina, tamanho: POR_PAGINA, tem_mais: false, desde, dias: 7,
  };
}

const DEMO_RECURSOS = [
  { id: "habeas_corpus", rotulo: "Habeas Corpus" },
  { id: "apelacao_criminal", rotulo: "Apelação Criminal" },
  { id: "agravo_execucao", rotulo: "Agravo em Execução Penal" },
  { id: "recurso_sentido_estrito", rotulo: "Recurso em Sentido Estrito" },
  { id: "revisao_criminal", rotulo: "Revisão Criminal" },
  { id: "embargos_infringentes", rotulo: "Embargos Infringentes e de Nulidade" },
].map((r) => ({ ...r, ramo: "penal" }));
const DEMO_RECURSOS_CIVEIS = [
  { id: "apelacao_civel", rotulo: "Apelação Cível", ramo: "civel" },
  { id: "agravo_de_instrumento", rotulo: "Agravo de Instrumento", ramo: "civel" },
  { id: "recurso_inominado_civel", rotulo: "Recurso Inominado", ramo: "civel" },
];

async function demoVocabulario(recurso, extra = {}) {
  await pausa(120);
  const DEMO_SECCIONAIS = [{ uf: "ES", nome: "Espírito Santo" }];
  const civel = DEMO_RECURSOS_CIVEIS.some((r) => r.id === recurso);
  const recursos = extra.ramo === "todos" || civel ? [...DEMO_RECURSOS, ...DEMO_RECURSOS_CIVEIS] : DEMO_RECURSOS;
  if (!recurso) return { recursos, seccionais: DEMO_SECCIONAIS };
  // O cível de mentira: as áreas (sem número, como na API) e um relator sem câmara de titular.
  if (civel) return {
    recursos, seccionais: DEMO_SECCIONAIS, area: extra.area ?? null,
    areas: [{ nome: "Consumidor", palavras: "banco, plano de saúde" }, { nome: "Família" }, { nome: "Responsabilidade civil" }],
    desfecho: [{ id: "favoravel", rotulo: "Providos" }, { id: "desfavoravel", rotulo: "Não providos" }],
    camara: ["1ª Câmara Cível", "2ª Câmara Cível", "3ª Câmara Cível", "4ª Câmara Cível", "Câmaras Cíveis Reunidas", "Tribunal Pleno"],
    magistrado: [{ nome: "DESEMBARGADOR CÍVEL EXEMPLO", camara: null }, { nome: "DESEMBARGADORA CÍVEL EXEMPLO", camara: null }],
    assunto: ["Negativação indevida", "Plano de saúde"],
    comarca: [{ id: "vitoria", nome: "Vitória" }],
    periodo: { min: "2024-01-01", max: "2026-12-01" },
    ...(recurso === "recurso_inominado_civel" ? { camara: [1, 2, 3, 4, 5].map((n) => `Turma Recursal - ${n}ª Turma`) } : {}),
  };
  return {
    recursos,
    seccionais: DEMO_SECCIONAIS,
    desfecho: [
      { id: "favoravel", rotulo: "Concedidas" },
      { id: "desfavoravel", rotulo: "Não concedidas" },
    ],
    camara: ["1ª Câmara Criminal", "2ª Câmara Criminal"],
    // Mesmo formato da API: nome + a câmara de que ele é TITULAR. Vem do
    // cadastro da composição vigente, não de onde o nome aparece nos acórdãos.
    // O terceiro é `null` de propósito — é o substituto/convocado, o caso que
    // hoje não existe no acervo e que o seletor precisa saber desenhar.
    magistrado: [
      { nome: "DESEMBARGADOR EXEMPLO PRIMEIRO", camara: "1ª Câmara Criminal" },
      { nome: "DESEMBARGADORA EXEMPLO SEGUNDA", camara: "2ª Câmara Criminal" },
      { nome: "DESEMBARGADOR EXEMPLO CONVOCADO", camara: null },
    ],
    assunto: [...new Set(DEMO_ITENS.map((i) => i.assunto))].sort(),
    comarca: [
      { id: "vitoria", nome: "Vitória" },
      { id: "vila-velha", nome: "Vila Velha" },
      { id: "serra", nome: "Serra" },
    ],
    // As bordas do calendário. Na API de verdade vêm do acórdão mais antigo e
    // do mais novo do recurso escolhido; aqui, dos próprios itens fictícios.
    periodo: {
      min: DEMO_ITENS.map((i) => i.data).sort()[0],
      max: DEMO_ITENS.map((i) => i.data).sort().at(-1),
    },
  };
}
