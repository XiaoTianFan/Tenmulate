import type { ReactNode } from 'react';
import './startPanel.css';

type Mode = 'drill' | 'comparison' | 'replay';

/** The three file workspaces share an entry layout. Each diagram shows
 * the operation available once a drill or a local file is open. */
export function StartPanel({ mode, title, children }: { mode: Mode; title: string; children: ReactNode }) {
  return <section className="start-panel">
    <div className="start-copy">
      <h1>{title}</h1>
      {children}
    </div>
    <svg className="start-illustration" viewBox="0 0 310 250" aria-hidden="true" fill="none">
      {mode === 'comparison' ? <ComparisonMark/> : <CourtMark drill={mode === 'drill'}/>}
    </svg>
  </section>;
}

function CourtMark({ drill }: { drill: boolean }) {
  return <>
    <path fill="currentColor" fillOpacity=".045" d="M14 216 104 38H207L297 216Z"/>
    <g stroke="currentColor" strokeWidth="1.6">
      <path d="M14 216 104 38H207L297 216ZM49 216 117 38M262 216 194 38M79 137H232M110 57H201M155.5 57V137"/>
      <path d="M51 85H260M51 78V92M260 78V92" strokeWidth="3"/>
    </g>
    {drill ? <>
      <g stroke="var(--accent)" strokeWidth="2">
        <path d="M123 49 201 183 184 49"/>
        <path strokeDasharray="4 5" d="M184 49 85 183"/>
        <path fill="var(--selected)" d="M118 44H128V54H118ZM179 44H189V54H179Z"/>
        <ellipse cx="85" cy="183" rx="17" ry="9" opacity=".7"/>
      </g>
      <g fill="var(--accent)"><circle cx="85" cy="183" r="4"/><circle cx="201" cy="183" r="5"/></g>
    </> : <>
      <g stroke="var(--accent)" strokeWidth="2"><path d="M55 189Q141 14 216 122"/><path strokeDasharray="4 5" d="M216 122Q229 88 252 79"/></g>
      <g fill="var(--accent)"><circle cx="55" cy="189" r="5"/><circle cx="216" cy="122" r="5"/></g>
    </>}
  </>;
}

function ComparisonMark() {
  return <>
    {[0, 1].map(i => <g key={i} transform={`translate(${10+i*151} 43)`}>
      <rect width="138" height="119" fill="currentColor" fillOpacity=".045" stroke="currentColor" strokeWidth="1.6"/>
      <g stroke="currentColor" strokeWidth="1.5">
        <path d="M0 93H138M22 119L48 93H90L116 119M34 107H104M69 93V107"/>
        <g transform={i ? 'translate(93 50) rotate(40)' : 'translate(94 49) rotate(24)'}>
          <ellipse rx="14" ry="20"/>
          <path d="M-9 15L0 33 9 15M0 33V59M-5 -18V18M4 -18V18M-12 -8H12M-14 1H14M-12 10H12"/>
        </g>
      </g>
      <path d={i ? 'M13 72Q34 44 74 46' : 'M13 30Q40 26 74 46'} stroke="var(--accent)" strokeWidth="2" strokeDasharray="5 4"/>
      <circle cx="74" cy="46" r="5" fill="var(--accent)"/>
    </g>)}
    <path d="M10 183H300M10 199H300" stroke="currentColor" strokeWidth="2"/>
    <path d="M66 183H157M39 199H157" stroke="var(--accent)" strokeWidth="3"/>
    <path d="M152 171H162L158 177V208H156V177Z" fill="var(--accent)"/>
  </>;
}
