// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { cronogramaDeCsv, csvDoCronograma, lerCsv, lerData, lerDuracao, lerPredecessoras, ordemDasDatas } from './csv';
import { dobrar, escreverIcal } from './ical';
import { extrasParaImportar, resumoImportacao } from './extras';
import { formatoDe, lerArquivo } from './index';
import { escreverJson, lerJson } from './json';
import { associarRecurso, ordenarPaiAntes, paraImportar, pessoaDoArquivo, prioridadeDeMsp, vazio } from './modelo';
import { escreverMspdi, horasDeIso, lerMspdi } from './mspdi';

/* Um MSPDI como o MS Project grava (resumido): tarefa de projeto UID 0,
   fase com filhos, marco, ligações com defasagem, restrição, data limite,
   calendário com feriado, recurso sem nome e atribuição "não atribuída". */
const XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Project xmlns="http://schemas.microsoft.com/project">
  <SaveVersion>14</SaveVersion><Name>Amp.xml</Name><Title>NeuroAmp</Title>
  <StartDate>2026-03-02T08:00:00</StartDate><StatusDate>2026-03-06T17:00:00</StatusDate>
  <CalendarUID>1</CalendarUID><MinutesPerDay>480</MinutesPerDay>
  <Calendars><Calendar><UID>1</UID><Name>Padrão</Name><IsBaseCalendar>1</IsBaseCalendar>
    <WeekDays>
      <WeekDay><DayType>1</DayType><DayWorking>0</DayWorking></WeekDay>
      <WeekDay><DayType>2</DayType><DayWorking>1</DayWorking></WeekDay>
      <WeekDay><DayType>3</DayType><DayWorking>1</DayWorking></WeekDay>
      <WeekDay><DayType>4</DayType><DayWorking>1</DayWorking></WeekDay>
      <WeekDay><DayType>5</DayType><DayWorking>1</DayWorking></WeekDay>
      <WeekDay><DayType>6</DayType><DayWorking>1</DayWorking></WeekDay>
      <WeekDay><DayType>7</DayType><DayWorking>0</DayWorking></WeekDay>
    </WeekDays>
    <Exceptions><Exception><EnteredByOccurrences>0</EnteredByOccurrences>
      <TimePeriod><FromDate>2026-04-03T00:00:00</FromDate><ToDate>2026-04-03T23:59:00</ToDate></TimePeriod>
      <Name>Sexta-feira Santa</Name><Type>1</Type><DayWorking>0</DayWorking></Exception></Exceptions>
  </Calendar></Calendars>
  <Tasks>
    <Task><UID>0</UID><ID>0</ID><Name>NeuroAmp</Name><OutlineLevel>0</OutlineLevel><Summary>1</Summary></Task>
    <Task><UID>10</UID><ID>1</ID><Name>Projeto da placa</Name><OutlineNumber>1</OutlineNumber><OutlineLevel>1</OutlineLevel>
      <Start>2026-03-02T08:00:00</Start><Finish>2026-03-06T17:00:00</Finish><Duration>PT40H0M0S</Duration>
      <Summary>1</Summary><Milestone>0</Milestone></Task>
    <Task><UID>11</UID><ID>2</ID><Name>Esquemático &amp; revisão</Name><OutlineNumber>1.1</OutlineNumber><OutlineLevel>2</OutlineLevel>
      <Priority>700</Priority><Start>2026-03-02T08:00:00</Start><Finish>2026-03-04T17:00:00</Finish><Duration>PT24H0M0S</Duration>
      <Work>PT36H0M0S</Work><PercentComplete>50</PercentComplete><ActualStart>2026-03-02T08:00:00</ActualStart>
      <Notes>Ver NRO-PES-007</Notes></Task>
    <Task><UID>12</UID><ID>3</ID><Name>Layout</Name><OutlineNumber>1.2</OutlineNumber><OutlineLevel>2</OutlineLevel>
      <Start>2026-03-06T08:00:00</Start><Finish>2026-03-06T17:00:00</Finish><Duration>PT8H0M0S</Duration>
      <ConstraintType>4</ConstraintType><ConstraintDate>2026-03-06T08:00:00</ConstraintDate>
      <Deadline>2026-03-13T17:00:00</Deadline><Manual>0</Manual>
      <PredecessorLink><PredecessorUID>11</PredecessorUID><Type>1</Type><CrossProject>0</CrossProject><LinkLag>4800</LinkLag><LagFormat>7</LagFormat></PredecessorLink>
    </Task>
    <Task><UID>13</UID><ID>4</ID><Name>Placa aprovada</Name><OutlineNumber>2</OutlineNumber><OutlineLevel>1</OutlineLevel>
      <Start>2026-03-06T17:00:00</Start><Finish>2026-03-06T17:00:00</Finish><Duration>PT0H0M0S</Duration><Milestone>1</Milestone>
      <PredecessorLink><PredecessorUID>12</PredecessorUID><Type>1</Type></PredecessorLink>
      <PredecessorLink><PredecessorUID>999</PredecessorUID><Type>1</Type><CrossProject>1</CrossProject></PredecessorLink>
    </Task>
    <Task><UID>14</UID><ID>5</ID><IsNull>1</IsNull></Task>
    <Task><UID>15</UID><ID>6</ID><Name>Firmware</Name><OutlineLevel>1</OutlineLevel><Manual>1</Manual>
      <Start>2026-03-09T08:00:00</Start><Finish>2026-03-11T17:00:00</Finish><Duration>PT24H0M0S</Duration>
      <PredecessorLink><PredecessorUID>11</PredecessorUID><Type>3</Type><LinkLag>-4800</LinkLag><LagFormat>7</LagFormat></PredecessorLink>
    </Task>
  </Tasks>
  <Resources>
    <Resource><UID>0</UID><ID>0</ID><Type>1</Type></Resource>
    <Resource><UID>1</UID><ID>1</ID><Name>Ana Souza</Name><Type>1</Type><EmailAddress>ana@nro.dev</EmailAddress></Resource>
    <Resource><UID>2</UID><ID>2</ID><Name>Solda</Name><Type>0</Type></Resource>
  </Resources>
  <Assignments>
    <Assignment><UID>1</UID><TaskUID>11</TaskUID><ResourceUID>1</ResourceUID><Units>0.5</Units><Work>PT12H0M0S</Work></Assignment>
    <Assignment><UID>2</UID><TaskUID>12</TaskUID><ResourceUID>-65535</ResourceUID><Units>1</Units></Assignment>
  </Assignments>
</Project>`;

describe('MS Project XML', () => {
  it('lê tarefas, hierarquia, ligações, calendário e recursos', () => {
    const c = lerMspdi(XML);
    expect(c.nome).toBe('NeuroAmp');
    expect(c.inicio).toBe('2026-03-02');
    expect(c.dataStatus).toBe('2026-03-06');
    expect(c.calendario).toEqual({ diasUteis: [1, 2, 3, 4, 5], horasDia: 8,
      excecoes: [{ data: '2026-04-03', util: false, nome: 'Sexta-feira Santa' }] });
    expect(c.tarefas.map(t => [t.chave, t.pai, t.tipo])).toEqual([
      ['10', null, 'fase'], ['11', '10', 'tarefa'], ['12', '10', 'tarefa'], ['13', null, 'marco'], ['15', null, 'tarefa'],
    ]);
    const esq = c.tarefas[1];
    expect(esq).toMatchObject({ titulo: 'Esquemático & revisão', duracao: 3, inicio: '2026-03-02', prazo: '2026-03-04',
      progresso: 50, estimativa_h: 36, inicio_real: '2026-03-02', prioridade: 'alta', descricao: 'Ver NRO-PES-007' });
    expect(c.tarefas[2]).toMatchObject({ restricao: 'snet', restricao_data: '2026-03-06', data_limite: '2026-03-13' });
    expect(c.tarefas[3]).toMatchObject({ inicio: '2026-03-06', prazo: '2026-03-06', duracao: 0 });
    expect(c.tarefas[4].modo).toBe('manual');
    expect(c.relacoes).toEqual([
      { de: '11', para: '12', tipo: 'fs', defasagem: 1 },
      { de: '12', para: '13', tipo: 'fs', defasagem: 0 },
      { de: '11', para: '15', tipo: 'ss', defasagem: -1 },
    ]);
    expect(c.recursos).toEqual([{ chave: '1', nome: 'Ana Souza', email: 'ana@nro.dev' }]);
    expect(c.alocacoes).toEqual([{ item: '11', recurso: '1', unidades: 0.5, trabalho_h: 12 }]);
    expect(c.avisos.join(' ')).toContain('outros projetos');
  });

  it('ida e volta: o que se escreve se lê igual', () => {
    const c = lerMspdi(XML);
    const xml = escreverMspdi(c, { nome: 'NeuroAmp', agora: '2026-03-06T10:00:00' });
    expect(xml).toContain('<Title>NeuroAmp</Title>');
    expect(xml).toContain('<Name>Esquemático &amp; revisão</Name>');
    expect(xml).toContain('<LinkLag>4800</LinkLag>');
    const d = lerMspdi(xml);
    expect(d.tarefas.map(t => [t.titulo, t.tipo, t.inicio, t.prazo, t.duracao, t.restricao, t.modo])).toEqual(
      c.tarefas.map(t => [t.titulo, t.tipo, t.inicio, t.prazo, t.duracao, t.restricao, t.modo]));
    const chave = new Map(c.tarefas.map((t, i) => [t.chave, d.tarefas[i].chave]));
    expect(d.relacoes).toEqual(c.relacoes.map(r => ({ ...r, de: chave.get(r.de), para: chave.get(r.para) })));
    expect(d.tarefas[1].pai).toBe(d.tarefas[0].chave);
    expect(d.calendario).toEqual(c.calendario);
    expect(d.alocacoes).toEqual([{ item: d.tarefas[1].chave, recurso: '1', unidades: 0.5, trabalho_h: 12 }]);
  });

  it('rejeita o que não é MSPDI e explica o .mpp', () => {
    expect(() => lerMspdi('<a><b></a>')).toThrow(/XML válido/);
    expect(() => lerMspdi('<Outra/>')).toThrow(/MS Project XML/);
    expect(() => formatoDe('plano.mpp', '')).toThrow(/Salvar como/);
    expect(horasDeIso('PT7H30M0S')).toBe(7.5);
    expect(horasDeIso('P1DT2H')).toBe(26);
    expect(prioridadeDeMsp(500)).toBe('media');
  });
});

describe('CSV', () => {
  it('lê aspas, separador e quebras', () => {
    expect(lerCsv('a;b\n"x;y";"com ""aspas"""\r\n"várias\nlinhas";2\n\n')).toEqual([['a', 'b'], ['x;y', 'com "aspas"'], ['várias\nlinhas', '2']]);
    expect(lerCsv('a,b\n1,2')).toEqual([['a', 'b'], ['1', '2']]);
    expect(lerCsv('a\tb\n1\t2')).toEqual([['a', 'b'], ['1', '2']]);
  });

  it('datas, durações e predecessoras como o MS Project escreve', () => {
    expect(lerData('Seg 02/03/26 08:00')).toBe('2026-03-02');
    expect(lerData('2026-03-02T08:00:00')).toBe('2026-03-02');
    expect(lerData('3/2/2026', 'mdy')).toBe('2026-03-02');
    expect(lerData('2 de março de 2026')).toBe('2026-03-02');
    expect(lerData('March 2, 2026')).toBe('2026-03-02');
    expect(lerData('31/02/2026')).toBeNull();
    expect(lerData('NA')).toBeNull();
    expect(ordemDasDatas(['3/14/26'], false)).toBe('mdy');
    expect(ordemDasDatas(['14/3/26'], true)).toBe('dmy');
    expect(lerDuracao('3 dias')).toBe(3);
    expect(lerDuracao('2,5d')).toBe(2.5);
    expect(lerDuracao('24 hrs')).toBe(3);
    expect(lerDuracao('2 sem')).toBe(10);
    expect(lerDuracao('1 mês')).toBe(20);
    expect(lerDuracao('5 days?')).toBe(5);
    expect(lerPredecessoras('3;5TI+2 dias;7II-1d;9TT;2FS+16h')).toEqual([
      { id: '3', tipo: 'fs', defasagem: 0 }, { id: '5', tipo: 'fs', defasagem: 2 }, { id: '7', tipo: 'ss', defasagem: -1 },
      { id: '9', tipo: 'ff', defasagem: 0 }, { id: '2', tipo: 'fs', defasagem: 2 },
    ]);
    expect(lerPredecessoras('3FS+1 wk,4SF')).toEqual([{ id: '3', tipo: 'fs', defasagem: 5 }, { id: '4', tipo: 'sf', defasagem: 0 }]);
  });

  it('lê a planilha exportada do MS Project em português', () => {
    const csv = 'Id;Nome;Duração;Início;Término;Predecessoras;Nível da estrutura de tópicos;Nomes dos recursos;% concluída\n'
      + '1;Projeto;5 dias;Seg 02/03/26;Sex 06/03/26;;1;;0%\n'
      + '2;Esquemático;3 dias;Seg 02/03/26;Qua 04/03/26;;2;Ana Souza[50%];50%\n'
      + '3;Layout;1 dia;Sex 06/03/26;Sex 06/03/26;2TI+1 dia;2;"Ana Souza; Bruno Lima";0%\n'
      + '4;Aprovada;0 dias;Sex 06/03/26;Sex 06/03/26;3;1;;0%\n'
      + '5;Órfã;1 dia;;;99;1;;100%\n';
    const c = cronogramaDeCsv(csv);
    expect(c.tarefas.map(t => [t.chave, t.pai, t.tipo, t.duracao, t.status])).toEqual([
      ['1', null, 'fase', null, 'a_fazer'], ['2', '1', 'tarefa', 3, 'fazendo'], ['3', '1', 'tarefa', 1, 'a_fazer'],
      ['4', null, 'marco', 0, 'a_fazer'], ['5', null, 'tarefa', 1, 'concluida'],
    ]);
    expect(c.relacoes).toEqual([{ de: '2', para: '3', tipo: 'fs', defasagem: 1 }, { de: '3', para: '4', tipo: 'fs', defasagem: 0 }]);
    expect(c.recursos.map(r => r.nome)).toEqual(['Ana Souza', 'Bruno Lima']);
    expect(c.alocacoes).toEqual([
      { item: '2', recurso: 'r1', unidades: 0.5 }, { item: '3', recurso: 'r1', unidades: 1 }, { item: '3', recurso: 'r2', unidades: 1 },
    ]);
    expect(c.avisos).toEqual(['Linha 6: a predecessora 99 não existe na planilha.']);
  });

  it('em inglês, com EAP no lugar do nível', () => {
    const csv = 'WBS,Task Name,Start,Finish,Duration,Predecessors\n1,Design,3/2/26,3/4/26,3d,\n1.1,Schematic,3/2/26,3/3/26,2d,\n2,Review,3/5/26,3/5/26,1d,1\n';
    const c = cronogramaDeCsv(csv);
    expect(c.tarefas.map(t => [t.titulo, t.pai, t.tipo, t.inicio])).toEqual([
      ['Design', null, 'fase', '2026-03-02'], ['Schematic', '1', 'tarefa', '2026-03-02'], ['Review', null, 'tarefa', '2026-03-05'],
    ]);
    expect(c.relacoes).toEqual([{ de: '1', para: '3', tipo: 'fs', defasagem: 0 }]);
  });

  it('ida e volta pela planilha do Projects', () => {
    const c = lerMspdi(XML);
    const csv = csvDoCronograma(c);
    expect(csv.startsWith('﻿Id;EAP;Código;Nome')).toBe(true);
    expect(csv).toContain('2TI+1 dia');
    const d = cronogramaDeCsv(csv);
    expect(d.tarefas.map(t => [t.titulo, t.tipo, t.inicio, t.prazo, t.restricao, t.data_limite, t.modo, t.estimativa_h])).toEqual(
      c.tarefas.map(t => [t.titulo, t.tipo, t.inicio, t.prazo, t.restricao, t.data_limite, t.modo, t.estimativa_h]));
    expect(d.relacoes.length).toBe(3);
    expect(d.alocacoes[0].unidades).toBe(0.5);
  });

  it('sem coluna de nome, explica', () => {
    expect(() => cronogramaDeCsv('a;b\n1;2')).toThrow(/coluna do nome/);
  });
});

describe('JSON e iCal', () => {
  it('JSON do Projects: ida e volta e validação', () => {
    const c = lerMspdi(XML);
    const txt = escreverJson({ exportado_em: '2026-03-06T10:00:00Z', plano: { codigo: 'AMP' }, cronograma: c });
    const { cronograma, plano } = lerJson(txt);
    expect(plano).toEqual({ codigo: 'AMP' });
    expect(cronograma.tarefas).toEqual(c.tarefas.map(t => ({ ...t, codigo: null, status: null, etiquetas: [],
      descricao: t.descricao ?? null, estimativa_h: t.estimativa_h ?? null, responsavel: null })));
    expect(lerJson('{"tarefas":[{"chave":"a","titulo":"A","responsavel":11}]}').cronograma.tarefas[0].responsavel).toBe(11);
    expect(cronograma.relacoes).toEqual(c.relacoes);
    expect(() => lerJson('{')).toThrow(/JSON válido/);
    expect(() => lerJson('{"formato":"outro"}')).toThrow(/desconhecido/);
    expect(() => lerJson('{"versao":2,"tarefas":[]}')).toThrow(/mais nova/);
    expect(lerJson('{"tarefas":[{"chave":"a","tipo":"x","inicio":"ontem"},{"chave":"a"}]}').cronograma.tarefas[0])
      .toMatchObject({ tipo: 'tarefa', inicio: null });
  });

  it('iCal com dia inteiro, escape e dobra', () => {
    const ics = escreverIcal('Marcos; NRO', [
      { uid: 'x@projects', titulo: 'EQU-3, placa aprovada', inicio: '2026-03-06', descricao: 'linha 1\nlinha 2', url: 'https://projects.neurodynamics.dev/#/t/EQU-3' },
      { uid: 'y@projects', titulo: 'Fase', inicio: '2026-03-02', fim: '2026-03-06' },
    ], new Date('2026-03-01T12:00:00Z'));
    expect(ics).toContain('X-WR-CALNAME:Marcos\\; NRO');
    expect(ics).toContain('DTSTART;VALUE=DATE:20260306\r\nDTEND;VALUE=DATE:20260307');
    expect(ics).toContain('SUMMARY:EQU-3\\, placa aprovada');
    expect(ics).toContain('DESCRIPTION:linha 1\\nlinha 2');
    expect(ics).toContain('DTEND;VALUE=DATE:20260307\r\nSUMMARY:Fase');
    expect(ics).toContain('DTSTAMP:20260301T120000Z');
    const longa = dobrar('DESCRIPTION:' + 'ação '.repeat(40));
    for (const l of longa.split('\r\n')) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
    expect(longa.replace(/\r\n /g, '')).toBe('DESCRIPTION:' + 'ação '.repeat(40));
  });
});

describe('o resto do plano no JSON do Projects', () => {
  const arquivo = () => {
    const c = vazio();
    c.tarefas = [
      { chave: 'f', titulo: 'Coleta', tipo: 'fase' },
      { chave: 'a', pai: 'f', titulo: 'Entrevistas', tipo: 'tarefa', responsavel: 11 },
      { chave: 'b', pai: 'f', titulo: 'Questionário', tipo: 'tarefa' },
    ];
    c.recursos = [{ chave: 'r11', nome: 'Bruno Tavares', registro: 11 }];
    return escreverJson({
      exportado_em: '2026-12-04T12:00:00Z',
      plano: { codigo: 'EQUIO', linha_base_ativa: 1 },
      cronograma: c,
      extras: {
        riscos: [
          { codigo: 'RSK-2', tipo: 'x', titulo: ' Baixa adesão ', probabilidade: 3, impacto: 9, estrategia: 'mitigar', responsavel: 17,
            status: 'monitorando', revisar_em: '2027-03-15', atividades: ['b', 'a', 'b', 'zz'], criado_por: 11 },
          { tipo: 'risco', titulo: '  ' },
        ],
        quadros: [
          { nome: 'Quadro', tipo: 'status', config: { wip: { fazendo: 2 } }, colunas: [] },
          { nome: 'Por pessoa', tipo: 'responsavel', config: { wip: { 11: 2, '': 1, 42: 3 } }, colunas: [] },
          { nome: 'Entregas', tipo: 'manual', config: {},
            colunas: [{ nome: 'A fazer', ordem: 1, cor: null, wip: null, conclui: false }, { nome: 'Feito', ordem: 2, cor: 'Verde!', wip: 4, conclui: true }],
            cartoes: [{ atividade_id: 'a', coluna: 1, ordem: 2 }, { atividade_id: 'b', coluna: 7 }, { atividade_id: 'zz', coluna: 0 }] },
          { nome: 'Sprints', tipo: 'sprint', config: { wip: { sprint: 4 }, sprints: 2 }, colunas: [{ nome: 'S1' }] },
          { nome: 'Gantt', tipo: 'xyz' },
        ],
        engajamentos: [
          { registro: 11, inicio: '2027-03-01', fim: '2027-03-31', fte: 0.5, papel: 'Coordenação', estado: 'confirmado' },
          { registro: 11, inicio: '2027-04-01', fim: '2027-04-30', fte: 3 },
        ],
        linhas_base: [{ numero: 0, nome: 'Inicial' }, { numero: 1, nome: 'Aprovada' }],
        linha_base_ativa: [
          { atividade_id: 'a', codigo: 'EQU-7', titulo: 'Entrevistas', tipo: 'tarefa', pai_id: 'f', inicio: '2027-02-22', fim: '2027-02-26', duracao: 5, trabalho_h: 40 },
          { atividade_id: 'saiu', codigo: 'EQU-9', titulo: 'Piloto', tipo: 'tarefa', pai_id: 'f', fim: '2027-02-20' },
        ],
        status: [{ data: '2026-11-27' }],
        horas: [{ horas: 4 }, { horas: 2 }],
      },
    });
  };

  it('lê e confere os extras; quem eles citam entra nas pessoas da prévia', () => {
    const { cronograma: c, extras: x } = lerJson(arquivo());
    expect(x.riscos).toEqual([{ tipo: 'risco', codigo: 'RSK-2', titulo: 'Baixa adesão', descricao: null, probabilidade: 3, impacto: null,
      estrategia: 'mitigar', resposta: null, gatilho: null, responsavel: 17, status: 'monitorando', revisar_em: '2027-03-15', atividades: ['b', 'a'] }]);
    expect(x.quadros.map(q => q.nome)).toEqual(['Quadro', 'Por pessoa', 'Entregas', 'Sprints']);
    // o por sprint: as colunas são as sprints (não vêm no arquivo); o limite e o horizonte vêm na configuração
    expect(x.quadros[3]).toEqual({ nome: 'Sprints', tipo: 'sprint', config: { wip: { sprint: 4 }, sprints: 2 }, colunas: [], cartoes: [] });
    const manual = x.quadros[2];
    expect(manual.colunas).toEqual([{ nome: 'A fazer', cor: null, wip: null, conclui: false }, { nome: 'Feito', cor: null, wip: 4, conclui: true }]);
    expect(manual.cartoes).toEqual([{ item: 'a', coluna: 1, ordem: 2 }]);
    expect(x.engajamentos).toEqual([{ registro: 11, inicio: '2027-03-01', fim: '2027-03-31', fte: 0.5, papel: 'Coordenação', estado: 'confirmado', observacao: null }]);
    expect(x.linhaBase).toMatchObject({ numero: 1, nome: 'Aprovada' });
    expect(x.linhaBase!.itens.map(i => [i.item, i.pai, i.codigo, i.fim])).toEqual([['a', 'f', 'EQU-7', '2027-02-26'], ['saiu', 'f', 'EQU-9', '2027-02-20']]);
    expect(x.historico).toEqual({ status: 1, horas: 2 });
    expect(c.avisos.join(' ')).toMatch(/RAID sem título.*Gantt ficou de fora.*engajamento com datas ou FTE/);
    // o 17 (responsável do risco) e o 42 (coluna do quadro por pessoa) não estavam entre os recursos
    expect(c.recursos).toEqual([{ chave: 'r11', nome: 'Bruno Tavares', email: null, registro: 11 },
      { chave: 'r17', nome: 'Registro 17', registro: 17 }, { chave: 'r42', nome: 'Registro 42', registro: 42 }]);
    expect(lerJson('{"tarefas":[{"chave":"a"}]}').extras).toEqual({ riscos: [], quadros: [], engajamentos: [], linhaBase: null, historico: { status: 0, horas: 0 } });
  });

  it('as pessoas passam pela associação da prévia; só o escolhido entra', () => {
    const { cronograma: c, extras: x } = lerJson(arquivo());
    const escolha = new Map<string, number | null>([['r11', 7], ['r17', null], ['r42', 9]]);
    const pessoaDe = pessoaDoArquivo(c, r => escolha.get(r.chave) ?? null);
    const tudo = { riscos: true, quadros: true, engajamentos: true, linhaBase: true };
    const p = extrasParaImportar(x, tudo, pessoaDe) as { riscos: { responsavel: number | null }[]; quadros: { config: unknown }[];
      engajamentos: { registro: number }[]; linha_base: unknown };
    expect(p.riscos[0].responsavel).toBeNull();
    expect(p.quadros[1].config).toEqual({ wip: { 7: 2, '': 1, 9: 3 } });
    expect(p.engajamentos.map(e => e.registro)).toEqual([7]);
    expect(p.linha_base).toBe(x.linhaBase);
    expect(Object.keys(extrasParaImportar(x, { ...tudo, quadros: false, linhaBase: false }, pessoaDe))).toEqual(['riscos', 'engajamentos']);
    // quem ficou sem pessoa não leva o engajamento
    expect(extrasParaImportar(x, tudo, () => null)).not.toHaveProperty('engajamentos');
  });

  it('o aviso do fim conta o que entrou', () => {
    expect(resumoImportacao({ itens: 17, relacoes: 21, alocacoes: 1 })).toBe('Importação concluída: 17 tarefas, 21 dependências e 1 alocação.');
    expect(resumoImportacao({ itens: 1, relacoes: 0, alocacoes: 0, riscos: 2, quadros: 1, engajamentos: 3, linha_base: 0 }))
      .toBe('Importação concluída: 1 tarefa, 0 dependências, 0 alocações, 2 registros do RAID, 1 quadro, 3 engajamentos e a linha de base 0.');
  });
});

describe('para o banco', () => {
  it('pai antes do filho, recursos associados e status pelo progresso', () => {
    const c = lerMspdi(XML);
    c.tarefas.reverse();
    const pessoas = [{ registro: 7, nome: 'Ana Maria Souza', emails: ['ana@nro.dev'] }, { registro: 9, nome: 'Bruno Lima' }];
    const p = paraImportar(c, 'plano-1', r => associarRecurso(r, pessoas));
    const ordem = p.itens.map(i => i.chave);
    expect(ordem.indexOf('10')).toBeLessThan(ordem.indexOf('11'));
    const esq = p.itens.find(i => i.chave === '11')!;
    expect(esq).toMatchObject({ pai: '10', responsavel: 7, pessoas: [7], status: 'fazendo', progresso: 50 });
    expect(p.alocacoes).toEqual([{ item: '11', registro: 7, unidades: 0.5, trabalho_h: 12 }]);
    expect(p.itens.find(i => i.chave === '13')).toMatchObject({ tipo: 'marco', duracao: 0 });
    expect(associarRecurso({ chave: 'x', nome: 'bruno  LIMA' }, pessoas)).toBe(9);
    expect(associarRecurso({ chave: 'x', nome: 'Ana Souza' }, pessoas)).toBe(7);
    expect(associarRecurso({ chave: 'x', nome: 'Ninguém' }, pessoas)).toBeNull();
    expect(ordenarPaiAntes([{ chave: 'b', pai: 'a', titulo: 'b', tipo: 'tarefa' }, { chave: 'a', titulo: 'a', tipo: 'fase' }]).map(t => t.chave))
      .toEqual(['a', 'b']);
  });

  it('a associação da prévia manda, e o responsável do JSON passa por ela', () => {
    const c = vazio();
    c.tarefas = [
      { chave: 'a', titulo: 'A', tipo: 'tarefa', responsavel: 11 },
      { chave: 'b', titulo: 'B', tipo: 'tarefa', responsavel: 42 },
      { chave: 'c', titulo: 'C', tipo: 'tarefa', responsavel: 99 },
    ];
    c.recursos = [{ chave: 'r11', nome: 'Bruno Tavares', registro: 11 }, { chave: 'r42', nome: 'Hugo Reis', registro: 42 }];
    c.alocacoes = [{ item: 'a', recurso: 'r42', unidades: 0.5 }];
    // na prévia, o 11 do arquivo virou a pessoa 7 e o 42 ficou sem associação
    const escolha = new Map<string, number | null>([['r11', 7], ['r42', null]]);
    const p = paraImportar(c, 'plano-1', r => escolha.get(r.chave) ?? null);
    // o 99 não está entre os recursos do arquivo: não vira responsável sem passar pela prévia
    expect(p.itens.map(i => i.responsavel)).toEqual([7, null, null]);
    expect(p.alocacoes).toEqual([]);
  });

  it('descobre o formato pelo nome e pelo conteúdo', () => {
    expect(lerArquivo('plano.xml', XML).formato).toBe('mspdi');
    expect(lerArquivo('x.txt', '{"tarefas":[]}').formato).toBe('json');
    expect(lerArquivo('x.csv', 'Nome\nA').cronograma.tarefas.length).toBe(1);
  });
});
