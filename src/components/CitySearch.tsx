import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { Municipality, TerritoryProvider } from '../providers/types'

interface Props {
  territory: TerritoryProvider
  value: Municipality | null
  onChange: (m: Municipality | null) => void
}

const fmt = new Intl.NumberFormat('pt-BR')

/** Campo de cidade com autocompletar acessível (combobox ARIA). */
export function CitySearch({ territory, value, onChange }: Props) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [text, setText] = useState(value ? `${value.name} · ${value.uf}` : '')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)

  const options = useMemo(() => (open ? territory.searchMunicipalities(text, 6) : []), [open, text, territory])

  useEffect(() => {
    if (open && options[active]) {
      const item = document.getElementById(`${id}-opt-${active}`)
      const list = item?.parentElement
      if (!item || !list) return
      if (item.offsetTop < list.scrollTop) list.scrollTop = item.offsetTop
      if (item.offsetTop + item.offsetHeight > list.scrollTop + list.clientHeight) {
        list.scrollTop = item.offsetTop + item.offsetHeight - list.clientHeight
      }
    }
  }, [id, open, active, options])

  const pick = (m: Municipality) => {
    onChange(m)
    setText(`${m.name} · ${m.uf}`)
    setOpen(false)
    input.current?.blur()
  }

  return (
    <div className={open ? 'city-search is-editing' : 'city-search'}>
      <label htmlFor={`${id}-input`} className="city-search__label">
        Sua cidade
      </label>
      <input
        ref={input}
        enterKeyHint="search"
        autoCorrect="off"
        spellCheck={false}
        id={`${id}-input`}
        className="city-search__input"
        role="combobox"
        aria-expanded={open && options.length > 0}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open && options[active] ? `${id}-opt-${active}` : undefined}
        autoComplete="off"
        placeholder="Digite o nome da cidade"
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setOpen(true)
          setActive(0)
          if (value) onChange(null)
        }}
        onFocus={(e) => {
          if (value) e.currentTarget.select()
          setOpen(true)
          setActive(0)
        }}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') e.currentTarget.blur()
          if (!open || !options.length || e.nativeEvent.isComposing) return
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setActive((a) => (a + 1) % options.length)
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setActive((a) => (a - 1 + options.length) % options.length)
          } else if (e.key === 'Enter') {
            e.preventDefault()
            pick(options[active])
          }
        }}
      />
      {open && <button className="city-search__cancel" type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => input.current?.blur()}>Cancelar</button>}
      {open && options.length > 0 && (
        <ul id={`${id}-list`} role="listbox" className="city-search__list glass-wine">
          {options.map((m, i) => (
            <li
              key={m.code}
              id={`${id}-opt-${i}`}
              role="option"
              aria-selected={i === active}
              className="city-search__option"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(m)}
              onMouseEnter={() => setActive(i)}
            >
              <span>
                {m.name} <span className="city-search__uf">· {m.uf}</span>
              </span>
              {m.population != null && <span className="city-search__pop">{fmt.format(m.population)} hab.</span>}
            </li>
          ))}
        </ul>
      )}
      {open && text.trim().length >= 3 && !options.length && <p className="city-search__none">Nenhuma cidade com esse nome. Confira a grafia.</p>}
      <p className="sr-only" role="status" aria-live="polite">
        {open && text.trim().length >= 2 ? (options.length ? `${options.length} ${options.length === 1 ? 'cidade encontrada' : 'cidades encontradas'}` : 'Nenhuma cidade encontrada') : ''}
      </p>
    </div>
  )
}
