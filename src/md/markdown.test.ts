// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { alternarTarefa, codigosNoTexto, contarTarefas, mencoesNoTexto, renderizar, rotuloMencao, textoPuro } from './markdown';

const pessoas = [
  { registro: 7, nome: 'Ana Maria Souza' },
  { registro: 9, nome: 'Bruno Lima' },
  { registro: 12, nome: 'Ana' },
];
const codigo = (c: string) => {
  if (/^EQU-\d+$/.test(c)) return { href: `#/t/${c}`, titulo: 'Cartão' };
  if (/^NRO-/.test(c)) return { href: `https://membro.neurodynamics.dev/#/arquivos/${c}` };
  return null;
};

describe('markdown', () => {
  it('o básico do GitHub', () => {
    const h = renderizar('# Título\n\n**negrito** e *itálico* e ~~riscado~~ e `código`\nlinha 2');
    expect(h).toContain('<h3>Título</h3>');
    expect(h).toContain('<strong>negrito</strong>');
    expect(h).toContain('<em>itálico</em>');
    expect(h).toContain('<s>riscado</s>');
    expect(h).toContain('<code>código</code>');
    expect(h).toContain('<br>');
  });

  it('tabelas e links soltos', () => {
    const h = renderizar('| a | b |\n|---|--:|\n| 1 | 2 |\n\nveja https://neurodynamics.dev');
    expect(h).toContain('<div class="md-tabela"><table>');
    expect(h).toContain('text-align:right');
    expect(h).toMatch(/<a href="https:\/\/neurodynamics.dev" target="_blank" rel="noopener noreferrer">/);
  });

  it('não deixa passar HTML nem links perigosos', () => {
    const h = renderizar('<script>alert(1)</script> <img src=x onerror=alert(1)> [x](javascript:alert(1)) [y](data:text/html,oi)');
    expect(h).not.toContain('<script');
    expect(h).not.toContain('<img');
    expect(h).not.toContain('href="javascript:');
    expect(h).not.toContain('href="data:');
    expect(h).not.toMatch(/<a /);
    expect(h).toContain('&lt;script&gt;');
  });

  it('rotas do app ficam na mesma aba', () => {
    const h = renderizar('[plano](#/p/OCL)');
    expect(h).toContain('<a href="#/p/OCL">plano</a>');
  });

  it('menções pelo nome completo ou curto', () => {
    const h = renderizar('Fala @Ana Souza e @Bruno Lima, e também @Ana. Mas ana@x.com não.', { pessoas, eu: 9 });
    expect(h).toContain('<a href="#/pessoas/7" class="mencao" title="Ana Maria Souza">@Ana Souza</a>');
    expect(h).toContain('<a href="#/pessoas/9" class="mencao eu" title="Bruno Lima">@Bruno Lima</a>');
    expect(h).toContain('<a href="#/pessoas/12" class="mencao" title="Ana">@Ana</a>');
    expect(h).toContain('mailto:ana@x.com');
    expect(mencoesNoTexto('oi @Ana Souza e @Bruno Lima', pessoas, 9)).toEqual([7]);
    expect(mencoesNoTexto('oi @Anabela', pessoas)).toEqual([]);
    expect(rotuloMencao({ nome: 'Ana Maria Souza' })).toBe('Ana Souza');
  });

  it('códigos do SOMA viram link; o que não se conhece fica texto', () => {
    const h = renderizar('Depende de EQU-14 e do NRO-PES-007. COVID-19 não. `EQU-3` não.', { codigo });
    expect(h).toContain('<a href="#/t/EQU-14" class="md-cod" title="Cartão">EQU-14</a>');
    expect(h).toContain('href="https://membro.neurodynamics.dev/#/arquivos/NRO-PES-007"');
    expect(h).toContain('COVID-19 não');
    expect(h).toContain('<code>EQU-3</code>');
    expect(codigosNoTexto('EQU-14, EQU-14 e TRB-2')).toEqual(['EQU-14', 'TRB-2']);
  });

  it('listas de tarefas clicáveis, com a linha da fonte', () => {
    const fonte = 'Plano:\n\n- [ ] Comprar\n- [x] Montar **placa**\n  - [ ] sub\n1. [ ] numerada\n- [] não é tarefa';
    const h = renderizar(fonte, { tarefasEditaveis: true });
    expect(h).toContain('class="tem-tarefas"');
    expect(h).toMatch(/<li class="tarefa"><input type="checkbox" class="md-check" data-linha="2" aria-label="A fazer">Comprar/);
    expect(h).toMatch(/<li class="tarefa feita"><input type="checkbox" class="md-check" data-linha="3" checked="" aria-label="Feita">Montar <strong>placa<\/strong>/);
    expect(h).toContain('data-linha="4"');
    expect(h).toContain('data-linha="5"');
    expect(h).toContain('[] não é tarefa');
    expect(renderizar(fonte)).toContain('disabled');
    const nova = alternarTarefa(fonte, 2);
    expect(nova.split('\n')[2]).toBe('- [x] Comprar');
    expect(alternarTarefa(nova, 3).split('\n')[3]).toBe('- [ ] Montar **placa**');
    expect(alternarTarefa(fonte, 0)).toBe(fonte);
    expect(alternarTarefa('> - [ ] citada', 0)).toBe('> - [x] citada');
    expect(contarTarefas(fonte)).toEqual({ feitas: 1, total: 4 });
  });

  it('texto puro para resumos', () => {
    expect(textoPuro('# Oi\n\n- [x] **feito** [link](https://a.b)\n```\ncódigo\n```')).toBe('Oi feito link');
    expect(textoPuro('a'.repeat(300), 10)).toBe('aaaaaaaaa…');
  });
});
