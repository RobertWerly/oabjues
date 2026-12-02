// ============================================================================
// O tema (claro, papel, escuro) e o tamanho da letra do acórdão.
//
// O que fica no navegador é SÓ a palavra do tema e o tamanho da letra — nada
// da pessoa, nada da busca. A identificação continua sem guardar nada (ver a
// porta em jurisprudencia.js). O tema é aplicado antes de pintar pelo script
// pequeno no <head> de cada página; este módulo liga os botões.
//
// A primeira visita é sempre clara: é a cara da OAB, e o padrão do pedido.
// ============================================================================
import { hidratarIcones } from "./icones.js";
import { JUES } from "./jues.js";
import { hidratarBonecos } from "./bonecos.js";

const CHAVE = "oabjus-tema";
const CHAVE_LETRA = "oabjus-letra";
export const TEMAS = [
  { id: "claro", rotulo: "Tema claro", icone: "sol" },
  { id: "papel", rotulo: "Tema papel, para leitura longa", icone: "papel" },
  { id: "escuro", rotulo: "Tema escuro", icone: "lua" },
];

function ler(chave) {
  try { return localStorage.getItem(chave); } catch { return null; }
}
function gravar(chave, valor) {
  try { localStorage.setItem(chave, valor); } catch { /* armazenamento bloqueado: vale só nesta página */ }
}

export function temaAtual() {
  return document.documentElement.dataset.tema || "claro";
}

export function aplicarTema(id) {
  const raiz = document.documentElement;
  raiz.dataset.tema = id;
  gravar(CHAVE, id);
  for (const b of document.querySelectorAll("[data-tema-botao]")) {
    b.setAttribute("aria-pressed", String(b.dataset.temaBotao === id));
  }
}

/** Monta o seletor dentro de `.temas` (se houver) e liga os cliques. */
export function ligarTemas() {
  const caixa = document.querySelector(".temas");
  if (caixa && !caixa.children.length) {
    caixa.innerHTML = TEMAS.map((t) =>
      `<button type="button" data-tema-botao="${t.id}" aria-label="${t.rotulo}" title="${t.rotulo}">
         <span data-icone="${t.icone}"></span></button>`).join("");
  }
  hidratarIcones();
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-tema-botao]");
    if (b) aplicarTema(b.dataset.temaBotao);
  });
  aplicarTema(temaAtual());
}

// ── o tamanho da letra do acórdão ─────────────────────────────────────────
const LETRAS = [0.9375, 1.0625, 1.1875, 1.3125];

// O valor da página vale mais que o guardado: com o armazenamento bloqueado,
// cada clique ainda parte do tamanho que está na tela.
let letraDaPagina = null;

export function letraAtual() {
  if (letraDaPagina !== null) return letraDaPagina;
  const n = Number(ler(CHAVE_LETRA));
  return LETRAS.includes(n) ? n : LETRAS[1];
}

export function mudarLetra(passo) {
  const i = Math.min(LETRAS.length - 1, Math.max(0, LETRAS.indexOf(letraAtual()) + passo));
  letraDaPagina = LETRAS[i];
  gravar(CHAVE_LETRA, String(LETRAS[i]));
  document.documentElement.style.setProperty("--letra-teor", `${LETRAS[i]}rem`);
  return LETRAS[i];
}

export function aplicarLetra() {
  document.documentElement.style.setProperty("--letra-teor", `${letraAtual()}rem`);
}

// ── o logo do JUES no topo ────────────────────────────────────────────────
// O endereço sai de jues.js (o do HTML é só o de quem está sem JavaScript), e
// o balão aparece sozinho por alguns segundos ao abrir a página, para quem
// nunca passaria o mouse no logo saber que ele leva ao JUES.
export function ligarMarcaJues() {
  const a = document.getElementById("marca-jues");
  if (!a) return;
  a.href = JUES.site("topo");
  setTimeout(() => a.classList.add("mostrando"), 900);
  setTimeout(() => a.classList.remove("mostrando"), 6500);
}

hidratarBonecos();
ligarTemas();
aplicarLetra();
ligarMarcaJues();
