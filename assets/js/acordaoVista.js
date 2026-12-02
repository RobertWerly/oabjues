// ============================================================================
// A VISTA DO ACÓRDÃO — UMA SÓ, USADA POR DUAS TELAS.
//
// Ela nasceu dentro de `acordao.js`, presa ao `#conteudo` daquela página. A
// busca passou a precisar da MESMA vista sem sair da página (ver o comentário
// em `jurisprudencia.js` sobre voltar do acórdão), e havia dois caminhos:
// copiar as 180 linhas, ou dar um dono explícito a elas.
//
// Copiar estava fora de questão. Este projeto já pagou o preço de duas cópias
// da mesma verdade em composição de câmara e em rótulo de desfecho — as duas
// divergiram, e as duas viraram teste de paridade. Uma terceira não.
//
// Então: quem monta recebe o CONTAINER e procura dentro dele. Nada aqui usa
// `document.getElementById`, e é isso que permite a mesma vista existir numa
// página própria e dentro da busca sem as duas brigarem por id.
// ============================================================================
import { JUES as JUES_MOD } from "./jues.js";
import { esc, limparEspacos, dataBr, classeDistintivo } from "./formato.js";
import { icone } from "./icones.js";
import { mudarLetra } from "./tema.js";
import { boneco, AGENTES, NOMES } from "./bonecos.js";

// ── o MCP no fim do acórdão ────────────────────────────────────────────────
// Um bonequinho espia de baixo da borda quando o cartão entra na tela e diz
// que lê o acórdão. O agente muda de acórdão para acórdão (pelo id), para não
// ser sempre o mesmo.
function cartaoMcp(chave) {
  let h = 0;
  for (const c of String(chave)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const quem = AGENTES[h % AGENTES.length];
  return `
    <aside class="mcp-espia" aria-labelledby="mcp-espia-titulo">
      <div class="mcp-espia-palco" aria-hidden="true">
        <span class="mcp-fala">Deixa que eu leio!</span>
        <span class="mcp-chao"></span>
        ${boneco(quem, "mcp-espia-boneco")}
        <span class="mcp-nome mcp-espia-nome nome-${quem}">${NOMES[quem]}</span>
      </div>
      <div class="mcp-espia-texto">
        <strong id="mcp-espia-titulo">Seu agente lê o acórdão por você.</strong>
        <span>Com o MCP do JUES, peça ao Claude, ao ChatGPT, ao Grok ou ao Gemini: ele acha, lê e resume.</span>
        <a class="botao mcp-cta botao-pequeno" href="https://jurimetriaes.com/mcp-agentes?utm_source=oabes&amp;utm_medium=jurisprudencia&amp;utm_campaign=mcp-acordao" target="_blank" rel="noopener">Conectar meu agente ${icone("externo")}</a>
      </div>
    </aside>`;
}

function ligarEspia(alvo) {
  const el = alvo.querySelector(".mcp-espia");
  if (!el) return;
  if (!("IntersectionObserver" in window)) { el.classList.add("visto"); return; }
  const io = new IntersectionObserver((es) => {
    if (es.some((e) => e.isIntersecting)) { el.classList.add("visto"); io.disconnect(); }
  }, { threshold: 0.6 });
  io.observe(el);
}

const JUES = JUES_MOD.site("acordao");

/**
 * Monta o acórdão dentro de `alvo`.
 *
 * @param {HTMLElement} alvo        onde desenhar
 * @param {object}      d           o acórdão, como a API devolveu
 * @param {string}      rotuloRecurso  rótulo do recurso, para o cabeçalho
 * @param {boolean}     comTitulo   troca `document.title`. A página própria
 *        troca; a busca NÃO, senão o título da aba passaria a mentir sobre a
 *        lista que ainda está viva atrás da vista.
 */
export function montarAcordao(alvo, d, rotuloRecurso = "", comTitulo = true) {
  const q = (id) => alvo.querySelector(`#${CSS.escape(id)}`);

  const texto = limparEspacos(d.inteiro_teor);
  if (comTitulo) document.title = `${d.numero ?? "Acórdão"} — Jurisprudência criminal OAB-ES`;

  alvo.innerHTML = `
    <article class="acordao">
      <header class="acordao-cab">
        <div class="acordao-linha">
          <h1 class="numero-acordao" tabindex="-1">${esc(d.numero ?? "sem número")}</h1>
          <button type="button" class="botao-icone" id="copiar-numero" aria-label="Copiar o número do processo" title="Copiar o número do processo">${icone("copiar")}</button>
          <span class="selo ${classeDistintivo(d.resultado)}">${esc(d.resultado ?? "Sem resultado")}</span>
        </div>
        <p class="acordao-meta">${d.data ? `Julgado em ${dataBr(d.data)}, ` : ""}${esc(d.camara ?? "câmara não informada")}</p>
        <dl class="campos">
          <dt>Relator(a)</dt><dd class="valor-magistrado">${esc(d.magistrado ?? "não informado")}</dd>
          <dt>Classe</dt><dd class="valor-classe">${esc(rotuloRecurso || "não informada")}</dd>
          <dt>Assunto</dt><dd class="valor-assunto">${esc(d.assunto ?? "não informado")}</dd>
        </dl>
        <div class="faixa-jues">
          <img src="/public/logos/jues.png" alt="JUES" width="36" height="36">
          <p><strong>Como este relator costuma decidir?</strong> Perfil decisório, teses acolhidas e a jurimetria do recurso ficam no JUES.</p>
          <a class="botao botao-contorno botao-pequeno" href="${JUES}" target="_blank" rel="noopener noreferrer">Abrir no JUES ${icone("externo")}</a>
        </div>
      </header>

      <section aria-label="Conteúdo da decisão">
        <div class="barra-leitura">
          <div class="abas" role="tablist" aria-label="Formato do conteúdo">
            <button type="button" role="tab" id="aba-original" data-aba="original" aria-selected="true" aria-controls="painel-original">Inteiro teor</button>
            <button type="button" role="tab" id="aba-resumida" data-aba="resumida" aria-selected="false" aria-controls="painel-resumida" tabindex="-1">Resumo</button>
          </div>
          <div class="ferramentas">
            <button type="button" class="botao botao-texto botao-pequeno" id="copiar-ementa">${icone("copiar")} <span>Copiar texto</span></button>
            <button type="button" class="botao botao-texto botao-pequeno" id="abrir-busca" aria-expanded="false" aria-controls="barra-busca">${icone("busca")} Buscar no texto</button>
            <a class="botao botao-texto botao-pequeno" href="${processual(d.numero)}" target="_blank" rel="noopener noreferrer">TJES ${icone("externo")}</a>
            <span class="tamanho" role="group" aria-label="Tamanho da letra">
              <button type="button" data-letra="-1" aria-label="Letra menor">A</button>
              <button type="button" data-letra="1" aria-label="Letra maior">A</button>
            </span>
          </div>
        </div>

        <div class="busca-texto" id="barra-busca" hidden>
          ${icone("busca")}
          <label class="sr" for="busca-texto">Buscar no texto do acórdão</label>
          <input type="search" id="busca-texto" placeholder="Palavra ou trecho" autocomplete="off">
          <span id="ocorrencias" class="contagem" aria-live="polite" hidden></span>
          <button type="button" class="botao-icone" id="fechar-busca" aria-label="Fechar a busca no texto">${icone("fechar")}</button>
        </div>

        <div id="painel-original" role="tabpanel" aria-labelledby="aba-original">
          ${texto
            ? `<pre class="teor" id="teor"></pre>`
            : `<p class="teor-vazio">Texto integral não disponível: o acórdão não está no índice de jurisprudência do tribunal.</p>`}
          ${cartaoMcp(d.id ?? d.numero ?? "")}
        </div>

        <div id="painel-resumida" role="tabpanel" aria-labelledby="aba-resumida" hidden>
          <div class="resumida">
            <h2>O resumo deste acórdão fica no JUES</h2>
            <p>Esta busca mostra o texto do tribunal sem resumo e sem edição. No JUES estão o resumo, as teses e a jurimetria do caso.</p>
            <a class="botao botao-principal" href="${JUES}" target="_blank" rel="noopener noreferrer">Abrir no JUES ${icone("externo")}</a>
            <p class="discreto">Processo nº ${esc(d.numero ?? "sem número")}</p>
          </div>
        </div>
      </section>
    </article>`;

  // O texto entra por textContent e não por innerHTML: é documento do tribunal,
  // e um "<" no meio dele não pode virar marcação.
  const pre = q("teor");
  if (pre) pre.textContent = texto;
  ligarEspia(alvo);

  // ── copiar ──────────────────────────────────────────────────────────────
  async function copiar(botao, valor, rotulo) {
    try {
      await navigator.clipboard.writeText(valor ?? "");
      const antes = botao.innerHTML;
      botao.innerHTML = `${icone("certo")}${rotulo ? ` <span>${rotulo}</span>` : ""}`;
      setTimeout(() => { botao.innerHTML = antes; }, 1500);
    } catch { /* sem permissão de área de transferência */ }
  }
  q("copiar-numero").addEventListener("click", (e) =>
    copiar(e.currentTarget, d.numero, ""));
  q("copiar-ementa").addEventListener("click", (e) =>
    copiar(e.currentTarget, texto, "Copiado"));

  // ── abas ────────────────────────────────────────────────────────────────
  const abas = alvo.querySelectorAll("[data-aba]");
  function trocarAba(nome) {
    for (const b of abas) {
      b.setAttribute("aria-selected", String(b.dataset.aba === nome));
      b.tabIndex = b.dataset.aba === nome ? 0 : -1;
    }
    q("painel-original").hidden = nome !== "original";
    q("painel-resumida").hidden = nome !== "resumida";
    if (nome !== "original") fecharBusca();
  }
  for (const b of abas) b.addEventListener("click", () => trocarAba(b.dataset.aba));
  // As setas trocam de aba, como o padrão das abas pede.
  alvo.querySelector('[role="tablist"]').addEventListener("keydown", (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const atual = [...abas].findIndex((b) => b.getAttribute("aria-selected") === "true");
    const prox = abas[(atual + (e.key === "ArrowRight" ? 1 : abas.length - 1)) % abas.length];
    trocarAba(prox.dataset.aba);
    prox.focus();
  });

  // ── tamanho da letra ────────────────────────────────────────────────────
  for (const b of alvo.querySelectorAll("[data-letra]")) {
    b.addEventListener("click", () => mudarLetra(Number(b.dataset.letra)));
  }

  // ── buscar no texto ─────────────────────────────────────────────────────
  const barra = q("barra-busca"), campo = q("busca-texto"), contagem = q("ocorrencias");

  function fecharBusca() {
    barra.hidden = true;
    q("abrir-busca").setAttribute("aria-expanded", "false");
  }

  q("abrir-busca").addEventListener("click", () => {
    trocarAba("original");
    const abrindo = barra.hidden;
    barra.hidden = !abrindo;
    q("abrir-busca").setAttribute("aria-expanded", String(abrindo));
    if (abrindo) campo.focus();
  });

  q("fechar-busca").addEventListener("click", () => {
    campo.value = "";
    aplicarBusca();
    fecharBusca();
  });

  function aplicarBusca() {
    if (!pre) return;
    const termo = campo.value.trim();
    if (!termo) {
      pre.textContent = texto;
      contagem.hidden = true;
      return;
    }
    // Grifa a ocorrência EXATA do que foi digitado. `grifar()` do módulo
    // compartilhado estende a marca até o fim da palavra, o que é o certo para
    // radical de stemmer e errado para uma caixa de busca literal.
    //
    // esc() antes de montar a marcação: é documento do tribunal, e um "<" no
    // meio dele não pode virar tag.
    const re = new RegExp(`(${termo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi");
    pre.innerHTML = esc(texto).replace(re, "<mark>$1</mark>");
    const n = pre.querySelectorAll("mark").length;
    contagem.textContent = `${n} ${n === 1 ? "ocorrência" : "ocorrências"}`;
    contagem.hidden = false;
  }
  campo.addEventListener("input", aplicarBusca);
}

/** O painel de erro, também com dono explícito. */
export function erroAcordao(alvo, titulo, detalhe) {
  alvo.innerHTML = `
    <div class="erro-acordao">
      <h1 tabindex="-1">${esc(titulo)}</h1>
      <p>${esc(detalhe)}</p>
    </div>`;
}

function processual(numero) {
  return `https://sistemas.tjes.jus.br/consultaprocessual/consulta/${(numero ?? "").replace(/\D/g, "")}`;
}
