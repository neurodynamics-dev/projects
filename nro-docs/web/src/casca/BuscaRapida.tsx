import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useApi } from '../api/contexto';
import { Dialogo } from '../ui/sobreposicoes';
import { Botao, PillEstado } from '../ui/base';
import { rotuloRevisao } from '../dominio/codigos';

/* A busca do menu: pelo código ou pelo título, em qualquer natureza. */
export function BuscaRapida({ aberta, aoFechar, aoEscolher }: { aberta: boolean; aoFechar: () => void; aoEscolher: (codigo: string) => void }) {
  const api = useApi();
  const [texto, setTexto] = useState('');
  const [ativo, setAtivo] = useState(0);
  const termo = texto.trim();
  const { data, isFetching } = useQuery({ queryKey: ['busca', termo], queryFn: () => api.buscar(termo), enabled: aberta && termo.length > 1 });
  const res = termo.length > 1 ? data ?? [] : [];

  useEffect(() => {
    if (!aberta) setTexto('');
  }, [aberta]);
  useEffect(() => setAtivo(0), [termo]);

  return (
    <Dialogo aberto={aberta} aoFechar={aoFechar} titulo="Buscar no acervo" largo acoes={<Botao onClick={aoFechar}>Fechar</Botao>}>
      <div className="fld">
        <label htmlFor="busca-rapida">Código ou título</label>
        <input
          id="busca-rapida"
          autoComplete="off"
          placeholder="Por exemplo: USRS, NRO-PRO-004 ou bancada"
          value={texto}
          onChange={e => setTexto(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setAtivo(a => Math.min(a + 1, res.length - 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setAtivo(a => Math.max(a - 1, 0));
            } else if (e.key === 'Enter' && res[ativo]) aoEscolher(res[ativo].codigo);
          }}
          role="combobox"
          aria-expanded={res.length > 0}
          aria-controls="busca-res"
          aria-activedescendant={res[ativo] ? `busca-${res[ativo].codigo}` : undefined}
        />
      </div>
      <ul className="busca-res" id="busca-res" role="listbox" aria-label="Resultados">
        {res.map((i, n) => (
          <li key={i.codigo} id={`busca-${i.codigo}`} role="option" aria-selected={n === ativo} className={n === ativo ? 'hi' : ''} onMouseEnter={() => setAtivo(n)} onClick={() => aoEscolher(i.codigo)}>
            <span className="mono cod">{i.codigo}</span>
            <span className="tit">{i.titulo}</span>
            <span className="rev mono">{rotuloRevisao(i)}</span>
            <PillEstado estado={i.estado} />
          </li>
        ))}
        {termo.length > 1 && !isFetching && res.length === 0 && <li className="busca-nada">Nada com "{termo}". Tente outra palavra do título ou parte do código.</li>}
        {termo.length <= 1 && <li className="busca-nada">Digite duas letras ou mais. Setas escolhem, Enter abre.</li>}
      </ul>
    </Dialogo>
  );
}
