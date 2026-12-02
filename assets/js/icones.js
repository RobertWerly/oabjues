// ============================================================================
// Os ícones da página, em SVG no próprio HTML. Substituem o Font Awesome do
// CDN: um arquivo de terceiro a menos no ar, e o traço combina com a letra
// (linha de 1,9 com pontas redondas, no grid de 24). Desenhados aqui, não
// copiados de pacote.
//
// `icone("busca")` devolve a marcação; `[data-icone="busca"]` no HTML é
// trocado pelo SVG quando a página carrega (para as páginas sem outro script).
// ============================================================================
const D = {
  busca: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  copiar: '<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2.2"/><path d="M15.5 8.5V6.2A2.2 2.2 0 0 0 13.3 4H6.2A2.2 2.2 0 0 0 4 6.2v7.1a2.2 2.2 0 0 0 2.2 2.2h2.3"/>',
  certo: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  voltar: '<path d="M19 12H5"/><path d="m11 6-6 6 6 6"/>',
  esquerda: '<path d="m14.5 6-6 6 6 6"/>',
  direita: '<path d="m9.5 6 6 6-6 6"/>',
  baixo: '<path d="m6 9.5 6 6 6-6"/>',
  externo: '<path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>',
  livro: '<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H10a2 2 0 0 1 2 2v14a2.5 2.5 0 0 0-2.5-2.5H4z"/><path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H14a2 2 0 0 0-2 2v14a2.5 2.5 0 0 1 2.5-2.5H20z"/>',
  filtros: '<path d="M4 7h10"/><path d="M18 7h2"/><circle cx="16" cy="7" r="2"/><path d="M4 17h3"/><path d="M11 17h9"/><circle cx="9" cy="17" r="2"/>',
  fechar: '<path d="M6 6l12 12"/><path d="M18 6 6 18"/>',
  sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
  papel: '<path d="M6 3.5h8.5L19 8v12.5H6z"/><path d="M14.5 3.5V8H19"/><path d="M9 12.5h6.5M9 16h4.5"/>',
  lua: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  atencao: '<path d="M12 4 21 19.5H3z"/><path d="M12 10v4"/><path d="M12 17h.01"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5"/><path d="M12 8h.01"/>',
  erro: '<circle cx="12" cy="12" r="8.5"/><path d="m9 9 6 6M15 9l-6 6"/>',
  relogio: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  calendario: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  desligado: '<path d="M9 7V3.5M15 7V3.5"/><path d="M6.5 7h11v3.5a5.5 5.5 0 0 1-11 0z"/><path d="M12 16v4.5"/>',
  escudo: '<path d="M12 3.5 19 6v5.5c0 4.3-3 7.6-7 9-4-1.4-7-4.7-7-9V6z"/><path d="m9 12 2 2 4-4"/>',
  suporte: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.5"/><path d="m6 6 3.5 3.5M14.5 14.5 18 18M18 6l-3.5 3.5M9.5 14.5 6 18"/>',
  mensagem: '<path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 3.5V17.5H5A1.5 1.5 0 0 1 3.5 16V7A1.5 1.5 0 0 1 5 5.5z"/>',
  email: '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="m4 7 8 6 8-6"/>',
  instagram: '<rect x="4" y="4" width="16" height="16" rx="4.5"/><circle cx="12" cy="12" r="3.8"/><path d="M16.8 7.2h.01"/>',
  recomecar: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4.5 9"/><path d="M4.5 4.5V9H9"/>',
  pessoa: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"/>',
  seta: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
};

/** O SVG do ícone `nome`. Decorativo por padrão (aria-hidden): o texto ao lado diz o que é. */
export function icone(nome, classe = "") {
  const d = D[nome];
  if (!d) return "";
  return `<svg class="icone${classe ? ` ${classe}` : ""}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${d}</svg>`;
}

/** Troca cada `[data-icone]` da página pelo SVG. */
export function hidratarIcones(raiz = document) {
  for (const el of raiz.querySelectorAll("[data-icone]")) {
    el.outerHTML = icone(el.dataset.icone, el.className || "");
  }
}
