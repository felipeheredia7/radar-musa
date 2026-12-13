import { useId } from 'react'

interface Props {
  /** Todos os bairros da cidade, em ordem alfabética. */
  names: string[]
  /** Atalhos em chips (cena, bairros das clientes, mais parceiros). */
  suggested: string[]
  value: string | null
  onChange: (name: string) => void
  /** Rótulo opcional no chip escolhido (ex.: "3 parceiros"). */
  badge?: string | null
  /** Parceiros compatíveis por bairro, para a lista completa. */
  counts?: Map<string, number>
}

/**
 * Escolha de bairro. Com poucos bairros, só chips (como na cena).
 * Com muitos, chips para os atalhos e uma lista com todos.
 */
export function DistrictPicker({ names, suggested, value, onChange, badge, counts }: Props) {
  const id = useId()
  const many = names.length > 6
  const chips = many ? [...new Set([...suggested, ...(value && !suggested.includes(value) ? [value] : [])])].filter((n) => names.includes(n)) : names
  return (
    <>
      <div className="districts__chips" role="radiogroup" aria-label="Bairro">
        {chips.map((name) => (
          <button
            key={name}
            type="button"
            role="radio"
            aria-checked={value === name}
            className={`chip${value === name ? ' is-on' : ''}`}
            onClick={() => onChange(name)}
          >
            {name}
            {value === name && badge && <span className="chip__count">{badge}</span>}
          </button>
        ))}
      </div>
      {many && (
        <div className="districts__more">
          <label htmlFor={id}>Outro bairro</label>
          <select id={id} value={value && names.includes(value) ? value : ''} onChange={(e) => e.target.value && onChange(e.target.value)}>
            <option value="">{names.length} bairros…</option>
            {names.map((n) => (
              <option key={n} value={n}>
                {n}
                {counts?.get(n) ? ` · ${counts.get(n)}` : ''}
              </option>
            ))}
          </select>
        </div>
      )}
    </>
  )
}
